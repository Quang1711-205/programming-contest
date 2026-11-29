import { TOPIC_CONFIG } from './topics.config';

export function getTopicIdsForProblem(category: string | null | undefined, title: string): string[] {
  const catLower = (category || '').toLowerCase();
  const titleLower = (title || '').toLowerCase();

  if (
    catLower.includes('web_fe') ||
    catLower.includes('html') ||
    catLower.includes('css') ||
    catLower.includes('sql') ||
    catLower.includes('web_frontend') ||
    titleLower.includes('html') ||
    titleLower.includes('css') ||
    titleLower.includes('web frontend')
  ) {
    return [];
  }

  const matchedTopics = new Set<string>();

  if (category) {
    const parts = category.split(/[;,|]+/).map(c => c.toLowerCase().trim()).filter(Boolean);
    for (const part of parts) {
      const normalizedPart = part.replace(/[-_]/g, ' ').replace(/\s+/g, ' ').trim();
      for (const [topicId, config] of Object.entries(TOPIC_CONFIG)) {
        const normalizedTopicId = topicId.toLowerCase().replace(/[-_]/g, ' ').trim();
        if (part === topicId || normalizedPart === normalizedTopicId) {
          matchedTopics.add(topicId);
          continue;
        }
        if (config.aliases.some(alias => {
          const normalizedAlias = alias.toLowerCase().replace(/[-_]/g, ' ').replace(/\s+/g, ' ').trim();
          return normalizedPart === normalizedAlias;
        })) {
          matchedTopics.add(topicId);
        }
      }
    }
  }

  if (matchedTopics.size === 0) {
    const titleLower = title.toLowerCase();
    for (const [topicId, config] of Object.entries(TOPIC_CONFIG)) {
      if (config.fallbackKeywords.some(kw => titleLower.includes(kw))) {
        matchedTopics.add(topicId);
      }
    }
  }

  if (matchedTopics.size === 0) {
    matchedTopics.add('programming_cpp');
  }

  return Array.from(matchedTopics);
}
