import { describe, expect, it } from 'vitest';

import { mergeDeveloperTasks } from '../developer-tasks.util';

const issue = (id: string, statusCategory: 'STARTED' | 'DONE', createdAt: string) => ({
  id,
  title: `Issue ${id}`,
  issueKey: `MIDA-${id}`,
  statusName: statusCategory === 'DONE' ? 'Done' : 'In Progress',
  statusCategory,
  appName: 'MIDA',
  createdAt,
  createdByName: 'Dev',
});

describe('mergeDeveloperTasks', () => {
  it('adds issues linked to the shop once and keeps finished ones last', () => {
    const tasks = mergeDeveloperTasks({
      recorded: [
        {
          issueId: 'a',
          title: 'Developer task created: MIDA-a Issue a',
          issueKey: null,
          statusName: null,
          statusCategory: null,
          appName: null,
          createdAt: '2026-12-01T00:00:00.000Z',
          createdByName: 'Tom',
        },
      ],
      linkedIssueIds: ['a', 'b', 'c', 'missing'],
      issues: new Map([
        ['a', issue('a', 'DONE', '2026-12-01T00:00:00.000Z')],
        ['b', issue('b', 'STARTED', '2026-11-01T00:00:00.000Z')],
        ['c', issue('c', 'STARTED', '2026-12-05T00:00:00.000Z')],
      ]),
    });

    expect(tasks.map((task) => [task.issueId, task.title, task.createdByName])).toEqual([
      ['c', 'Issue c', 'Dev'],
      ['b', 'Issue b', 'Dev'],
      ['a', 'Issue a', 'Tom'],
    ]);
  });
});
