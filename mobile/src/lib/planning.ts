export const planningIssues = (
  balanceIssues: string[],
  checkedThrough: string | null,
) =>
  balanceIssues.length ||
  checkedThrough === new Date().toISOString().slice(0, 10)
    ? balanceIssues
    : ['Check the closing balances for today before trying a plan.'];

export const statusCopy = (status: 'stable' | 'warning' | 'critical') =>
  status === 'stable'
    ? 'On track'
    : status === 'warning'
      ? 'Needs a closer look'
      : 'At risk';
