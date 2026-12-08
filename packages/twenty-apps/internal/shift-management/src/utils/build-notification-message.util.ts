// The Mattermost text of a notification. The bare URL goes on its own line so
// Mattermost links it; the page path is joined in because the hash link alone
// opens nothing.
export const buildNotificationMessage = ({
  title,
  body,
  link,
  crmBaseUrl,
  pagePath,
}: {
  title: string | null;
  body: string | null;
  link: string | null;
  crmBaseUrl: string;
  pagePath: string;
}): string => {
  const lines: string[] = [];

  if (title !== null && title.length > 0) {
    lines.push(`**${title}**`);
  }

  if (body !== null && body.length > 0) {
    lines.push(body);
  }

  if (link !== null && link.length > 0 && crmBaseUrl.length > 0) {
    lines.push(`${crmBaseUrl.replace(/\/+$/, '')}${pagePath}${link}`);
  }

  return lines.join('\n');
};
