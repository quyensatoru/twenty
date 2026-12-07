import { type ClientDeveloperTask } from '../types/dashboard';

type DeveloperIssueDetails = Omit<ClientDeveloperTask, 'issueId'> & { id: string };

// Tasks the BC opened from the client come first-hand from its timeline;
// issues Task Manager links to the client's shops are added after them.
export const mergeDeveloperTasks = ({
  recorded,
  linkedIssueIds,
  issues,
}: {
  recorded: ClientDeveloperTask[];
  linkedIssueIds: string[];
  issues: Map<string, DeveloperIssueDetails>;
}): ClientDeveloperTask[] => {
  const seen = new Set<string>();
  const merged: ClientDeveloperTask[] = [];

  for (const task of recorded) {
    if (seen.has(task.issueId)) {
      continue;
    }

    seen.add(task.issueId);

    const issue = issues.get(task.issueId);

    merged.push(
      issue === undefined
        ? task
        : {
            ...task,
            title: issue.title.length > 0 ? issue.title : task.title,
            issueKey: issue.issueKey,
            statusName: issue.statusName,
            statusCategory: issue.statusCategory,
            appName: task.appName ?? issue.appName,
          },
    );
  }

  for (const issueId of linkedIssueIds) {
    const issue = issues.get(issueId);

    if (seen.has(issueId) || issue === undefined) {
      continue;
    }

    seen.add(issueId);
    merged.push({
      issueId,
      title: issue.title,
      issueKey: issue.issueKey,
      statusName: issue.statusName,
      statusCategory: issue.statusCategory,
      appName: issue.appName,
      createdAt: issue.createdAt,
      createdByName: issue.createdByName,
    });
  }

  return merged.sort((left, right) => {
    const leftDone = left.statusCategory === 'DONE' ? 1 : 0;
    const rightDone = right.statusCategory === 'DONE' ? 1 : 0;

    return leftDone !== rightDone
      ? leftDone - rightDone
      : (right.createdAt ?? '').localeCompare(left.createdAt ?? '');
  });
};
