import { TOPIC_CONFIG } from './topics.config';

export interface Coordinate {
  x: number;
  y: number;
}

export function generateLayoutCoordinates(): Record<string, Coordinate> {
  const topicsByLevel: Record<number, string[]> = {};
  
  for (const [topicId, config] of Object.entries(TOPIC_CONFIG)) {
    const lvl = config.level;
    if (!topicsByLevel[lvl]) {
      topicsByLevel[lvl] = [];
    }
    topicsByLevel[lvl].push(topicId);
  }

  const coordinates: Record<string, Coordinate> = {};
  const startX = 120;
  const levelSpacingX = 260;
  const startY = 80;
  const levelSpacingY = 110;

  const MATH_TOPIC_IDS = ['algorithmic_number_theory', 'modular_matrix_math'];

  let maxNonMathNodes = 0;
  for (const list of Object.values(topicsByLevel)) {
    const nonMathCount = list.filter(id => !MATH_TOPIC_IDS.includes(id)).length;
    if (nonMathCount > maxNonMathNodes) {
      maxNonMathNodes = nonMathCount;
    }
  }

  let hasActiveMath = false;
  for (const list of Object.values(topicsByLevel)) {
    if (list.some(id => MATH_TOPIC_IDS.includes(id))) {
      hasActiveMath = true;
      break;
    }
  }

  const verticalMultiplier = maxNonMathNodes + (hasActiveMath ? 1.5 : 0);
  const totalGraphHeight = verticalMultiplier * levelSpacingY + startY * 2;
  const mathY = totalGraphHeight - startY - 20;

  for (const levelStr of Object.keys(topicsByLevel)) {
    const level = parseInt(levelStr);
    const allTopicsInLevel = topicsByLevel[level];
    const mathTopicsInLevel = allTopicsInLevel.filter(id => MATH_TOPIC_IDS.includes(id));
    const nonMathTopicsInLevel = allTopicsInLevel.filter(id => !MATH_TOPIC_IDS.includes(id));

    const nonMathCount = nonMathTopicsInLevel.length;
    const levelHeight = nonMathCount * levelSpacingY;
    const upperHeight = totalGraphHeight - (hasActiveMath ? levelSpacingY * 1.2 : 0);
    const topOffset = (upperHeight - levelHeight) / 2;

    nonMathTopicsInLevel.forEach((topicId, index) => {
      coordinates[topicId] = {
        x: startX + level * levelSpacingX,
        y: topOffset + index * levelSpacingY + startY / 2,
      };
    });

    mathTopicsInLevel.forEach(topicId => {
      coordinates[topicId] = {
        x: startX + level * levelSpacingX,
        y: mathY,
      };
    });
  }

  return coordinates;
}

export function getGraphDimensions() {
  const topicsByLevel: Record<number, string[]> = {};
  for (const [topicId, config] of Object.entries(TOPIC_CONFIG)) {
    const lvl = config.level;
    if (!topicsByLevel[lvl]) {
      topicsByLevel[lvl] = [];
    }
    topicsByLevel[lvl].push(topicId);
  }

  const startX = 120;
  const levelSpacingX = 260;
  const startY = 80;
  const levelSpacingY = 110;

  const MATH_TOPIC_IDS = ['algorithmic_number_theory', 'modular_matrix_math'];

  let maxNonMathNodes = 0;
  for (const list of Object.values(topicsByLevel)) {
    const nonMathCount = list.filter(id => !MATH_TOPIC_IDS.includes(id)).length;
    if (nonMathCount > maxNonMathNodes) {
      maxNonMathNodes = nonMathCount;
    }
  }

  let hasActiveMath = false;
  for (const list of Object.values(topicsByLevel)) {
    if (list.some(id => MATH_TOPIC_IDS.includes(id))) {
      hasActiveMath = true;
      break;
    }
  }

  const verticalMultiplier = maxNonMathNodes + (hasActiveMath ? 1.5 : 0);
  const numLevels = Object.keys(topicsByLevel).length;

  return {
    width: startX + numLevels * levelSpacingX + 100,
    height: verticalMultiplier * levelSpacingY + startY * 2,
  };
}
