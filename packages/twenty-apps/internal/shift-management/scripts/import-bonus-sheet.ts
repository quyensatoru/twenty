// Copies the old "[SAE] All reviews + bonus" sheet into the CRM. Prints the
// plan; writes only with --apply. A rerun adds nothing twice.
//
//   yarn import:bonus-sheet --remote mida-dev --file sheet.xlsx [--apply]
//     [--closed-through 2026-11] [--member "Chloe=<workspaceMember id>"]
//
// --member "Emma=" keeps someone by name only, without a CRM account.
// --remote is a name from `twenty remote`; without it TWENTY_API_URL and
// TWENTY_API_KEY are read.
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';

import {
  APP_REVIEW_SELECTION,
  BONUS_MONTH_SELECTION,
} from '../src/constants/record-selections';
import { type AppReviewRow } from '../src/types/app-review-row';
import { type BonusMonthRow } from '../src/types/bonus-rows';
import { type Connection } from '../src/types/connection';
import {
  type ImportPlan,
  planImport,
  type SheetPerson,
} from './bonus-sheet/plan-import';
import { readXlsx } from './bonus-sheet/read-xlsx';

const PAGE_SIZE = 200;
const CREATE_BATCH_SIZE = 60;

const { values: options } = parseArgs({
  options: {
    file: { type: 'string' },
    remote: { type: 'string' },
    apply: { type: 'boolean', default: false },
    'closed-through': { type: 'string', default: '2026-11' },
    member: { type: 'string', multiple: true, default: [] },
  },
});

const namedByHand = options.member.map((entry) => {
  const separator = entry.lastIndexOf('=');

  return {
    name: entry.slice(0, separator),
    memberId: entry.slice(separator + 1),
  };
});

const readTarget = (): { apiUrl: string; apiKey: string } => {
  const remote =
    options.remote === undefined
      ? {
          apiUrl: process.env.TWENTY_API_URL,
          apiKey: process.env.TWENTY_API_KEY,
        }
      : (
          JSON.parse(
            readFileSync(path.join(homedir(), '.twenty/config.json'), 'utf8'),
          ) as {
            remotes: Record<string, { apiUrl?: string; apiKey?: string }>;
          }
        ).remotes[options.remote];

  if (!remote?.apiUrl || !remote.apiKey) {
    throw new Error('Give --remote, or TWENTY_API_URL and TWENTY_API_KEY.');
  }

  return { apiUrl: remote.apiUrl, apiKey: remote.apiKey };
};

const target = readTarget();

const request = async <TData>(
  query: string,
  variables: Record<string, unknown> = {},
): Promise<TData> => {
  const response = await fetch(new URL('/graphql', target.apiUrl), {
    method: 'POST',
    headers: {
      authorization: `Bearer ${target.apiKey}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ query, variables }),
  });
  const { data, errors } = (await response.json()) as {
    data?: TData;
    errors?: { message: string }[];
  };

  if (data === undefined || data === null || errors !== undefined) {
    throw new Error(
      errors?.map((error) => error.message).join('; ') ??
        `HTTP ${response.status}`,
    );
  }

  return data;
};

const listAll = async <TRow>(
  name: string,
  selection: string,
): Promise<TRow[]> => {
  const rows: TRow[] = [];
  let after: string | null = null;

  do {
    const data: Record<
      string,
      Connection<TRow> & {
        pageInfo: { hasNextPage: boolean; endCursor: string | null };
      }
    > = await request(
      `query List($after: String) { ${name}(first: ${PAGE_SIZE}, after: $after, orderBy: [{ id: AscNullsLast }]) { edges { node { ${selection} } } pageInfo { hasNextPage endCursor } } }`,
      { after },
    );
    const { edges, pageInfo } = data[name];

    rows.push(...edges.map((edge) => edge.node));
    after = pageInfo.hasNextPage ? pageInfo.endCursor : null;
  } while (after !== null);

  return rows;
};

const createAll = async (
  objectName: string,
  rows: Record<string, unknown>[],
): Promise<void> => {
  for (let start = 0; start < rows.length; start += CREATE_BATCH_SIZE) {
    await request(
      `mutation Create($data: [${objectName}CreateInput!]!) { create${objectName}s(data: $data) { id } }`,
      { data: rows.slice(start, start + CREATE_BATCH_SIZE) },
    );
    process.stdout.write('.');
  }
};

const updateOne = (
  objectName: string,
  id: string,
  data: Record<string, unknown>,
): Promise<unknown> =>
  request(
    `mutation Update($id: UUID!, $data: ${objectName}UpdateInput!) { update${objectName}(id: $id, data: $data) { id } }`,
    { id, data },
  );

type WorkspaceMember = {
  id: string;
  name: { firstName: string; lastName: string } | null;
};

const listPeople = async (): Promise<SheetPerson[]> => {
  const [members, shiftMembers] = await Promise.all([
    listAll<WorkspaceMember>(
      'workspaceMembers',
      'id name { firstName lastName }',
    ),
    listAll<{ memberId: string | null; crispName: string | null }>(
      'shiftMembers',
      'memberId crispName',
    ),
  ]);
  const candidates = members.map((member) => {
    const fullName =
      `${member.name?.firstName ?? ''} ${member.name?.lastName ?? ''}`.trim();

    return {
      memberId: member.id,
      names: [
        fullName,
        ...fullName.split(/[\s\-_.()]+/),
        ...shiftMembers
          .filter((entry) => entry.memberId === member.id)
          .flatMap((entry) => (entry.crispName ?? '').split(/[\s,]+/)),
      ].filter((name) => name !== ''),
    };
  });
  const countOwners = (name: string): number =>
    candidates.filter((person) =>
      person.names.some((entry) => entry.toLowerCase() === name.toLowerCase()),
    ).length;

  // A name two people share is nobody's until --member says whose it is.
  return candidates.map((person) => ({
    memberId: person.memberId,
    names: [
      person.names[0] ?? person.memberId,
      ...person.names
        .slice(1)
        .filter(
          (name) =>
            countOwners(name) === 1 &&
            !namedByHand.some(
              (entry) => entry.name.toLowerCase() === name.toLowerCase(),
            ),
        ),
      ...namedByHand
        .filter((entry) => entry.memberId === person.memberId)
        .map((entry) => entry.name),
    ],
  }));
};

const formatAmount = (amount: number): string =>
  String(amount).replace(/\B(?=(\d{3})+$)/g, '.');

const printPlan = (plan: ImportPlan): void => {
  console.log(`Nơi ghi: ${target.apiUrl}`);
  console.log(
    `Review: thêm ${plan.reviewsToCreate.length}, bổ sung ${plan.reviewsToUpdate.length}`,
  );
  console.log(`Khoản thưởng/trừ: thêm ${plan.itemsToCreate.length}`);
  console.log(`Tháng đã chốt: ${plan.months.length}`);

  for (const { month, snapshot } of plan.months) {
    const members = snapshot?.members ?? [];

    console.log(
      `  ${month}: ${members.length} người, thực nhận ${formatAmount(
        members.reduce((total, member) => total + member.net, 0),
      )}`,
    );
  }

  if (plan.skippedMonths.length > 0) {
    console.log(`Bỏ qua tháng CRM đã chốt: ${plan.skippedMonths.join(', ')}`);
  }

  console.log(
    `Lưu theo tên, không có tài khoản CRM: ${plan.formerNames.join(', ') || 'không có'}`,
  );
  console.log(
    plan.mismatches.length === 0
      ? `Khớp với bảng Total bonus của sheet (${plan.checkedMonth}).`
      : `LỆCH với bảng Total bonus (${plan.checkedMonth}):\n  ${plan.mismatches.join('\n  ')}`,
  );
};

const readFields = (selection: Record<string, unknown>): string =>
  Object.keys(selection).join(' ');

const run = async (): Promise<void> => {
  if (options.file === undefined) {
    throw new Error('Give the downloaded sheet with --file.');
  }

  const [people, storedReviews, storedItems, storedMonths] = await Promise.all([
    listPeople(),
    listAll<AppReviewRow>('appReviews', readFields(APP_REVIEW_SELECTION)),
    listAll<{ id: string }>('bonusItems', 'id'),
    listAll<BonusMonthRow>('bonusMonths', readFields(BONUS_MONTH_SELECTION)),
  ]);
  const plan = planImport({
    tabs: readXlsx(options.file),
    people,
    storedReviews,
    storedItemIds: storedItems.map((item) => item.id),
    storedMonths,
    lastClosedMonth: options['closed-through'],
  });

  printPlan(plan);

  const unansweredNames = plan.unmatchedCurrentNames.filter(
    (name) =>
      !namedByHand.some(
        (entry) =>
          entry.memberId === '' &&
          entry.name.toLowerCase() === name.toLowerCase(),
      ),
  );

  if (unansweredNames.length > 0) {
    throw new Error(
      `CS đang làm nhưng chưa khớp thành viên CRM: ${unansweredNames.join(', ')}. Thêm --member "Tên=<id>", hoặc "Tên=" nếu chỉ giữ theo tên.`,
    );
  }

  if (plan.mismatches.length > 0) {
    throw new Error('Số liệu lệch với sheet, chưa ghi gì.');
  }

  if (!options.apply) {
    console.log('Mới xem kế hoạch, chưa ghi gì. Thêm --apply để ghi.');

    return;
  }

  await createAll('AppReview', plan.reviewsToCreate);

  for (const { id, data } of plan.reviewsToUpdate) {
    await updateOne('AppReview', id, data);
  }

  await createAll('BonusItem', plan.itemsToCreate);

  // Last: a closed month is what stops a rerun from touching it again.
  const closedAt = new Date().toISOString();

  for (const month of plan.months) {
    const stored = storedMonths.find((row) => row.month === month.month);
    const data = {
      ...month,
      configPatch:
        month.configPatch === null
          ? (stored?.configPatch ?? null)
          : { ...month.configPatch, ...stored?.configPatch },
      closedAt,
    };

    if (stored === undefined) {
      await createAll('BonusMonth', [data]);
    } else {
      await updateOne('BonusMonth', stored.id, data);
    }
  }

  console.log('\nĐã ghi xong.');
};

run().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
