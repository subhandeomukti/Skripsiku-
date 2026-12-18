import type { CitationStyle, ThesisReference } from '../types/thesis';

export function formatCitation(ref: ThesisReference, style: CitationStyle, index?: number): string {
  const authors = ref.authors.trim();
  const year = ref.year.trim();
  const title = ref.title.trim();
  const journal = ref.journal?.trim();
  const volume = ref.volume?.trim();
  const issue = ref.issue?.trim();
  const pages = ref.pages?.trim();
  const doi = ref.doi?.trim();
  const city = ref.publisherCity?.trim();
  const cityPrefix = city ? `${city}: ` : '';
  const doiPart = doi ? ` https://doi.org/${doi.replace(/^https?:\/\/doi\.org\//i, '')}` : ref.url ? ` ${ref.url}` : '';

  if (style === 'IEEE') {
    const num = index !== undefined ? `[${index + 1}] ` : '';
    const volStr = volume ? `, vol. ${volume}` : '';
    const issueStr = issue ? `, no. ${issue}` : '';
    const pageStr = pages ? `, pp. ${pages}` : '';
    const jStr = journal ? `, ${cityPrefix}${journal}` : '';
    const doiStr = doi ? `, doi: ${doi}` : '';
    return `${num}${authors}, "${title}"${jStr}${volStr}${issueStr}${pageStr}, ${year}${doiStr}.`;
  }

  if (style === 'Harvard') {
    const volIssue = volume ? (issue ? `${volume}(${issue})` : volume) : '';
    const pagePart = pages ? `, pp. ${pages}` : '';
    const jPart = journal ? ` ${cityPrefix}${journal}${volIssue ? `, ${volIssue}` : ''}${pagePart}.` : '';
    return `${authors} (${year}) '${title}',${jPart}${doiPart}`;
  }

  if (style === 'Chicago') {
    const volIssue = volume ? ` ${volume}${issue ? `, no. ${issue}` : ''}` : '';
    const pagePart = pages ? `: ${pages}` : '';
    const jPart = journal ? ` ${cityPrefix}${journal}${volIssue} (${year})${pagePart}.` : ` (${year}).`;
    return `${authors}. "${title}."${jPart}${doiPart}`;
  }

  // Default APA 7
  const volIssue = volume ? (issue ? `, ${volume}(${issue})` : `, ${volume}`) : '';
  const pagePart = pages ? `, ${pages}` : '';
  const jPart = journal ? ` ${cityPrefix}${journal}${volIssue}${pagePart}.` : '';
  return `${authors} (${year}). ${title}.${jPart}${doiPart}`;
}

export function countWords(text: string): number {
  const cleaned = text.trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}
