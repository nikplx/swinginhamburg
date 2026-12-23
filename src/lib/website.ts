/** "https://www.example.org/kurse" -> "example.org". The CMS only sends valid http(s) URLs. */
export const websiteLabel = (url: string): string => new URL(url).hostname.replace(/^www\./, '');
