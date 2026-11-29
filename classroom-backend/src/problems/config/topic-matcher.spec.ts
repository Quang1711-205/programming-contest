import { getTopicIdsForProblem } from './topic-matcher';

describe('Topic Matcher Tests', () => {
  it('should match category "dsu" to nonlinear_data_structures topic', () => {
    const result = getTopicIdsForProblem('dsu', 'Bài toán tập hợp rời nhau');
    expect(result).toContain('nonlinear_data_structures');
  });

  it('should match title with fallback "tổng đoạn" to array_string_techniques topic', () => {
    const result = getTopicIdsForProblem(null, 'Tính tổng đoạn con liên tiếp');
    expect(result).toContain('array_string_techniques');
  });

  it('should match "lca" in title to tree_algorithms topic', () => {
    const result = getTopicIdsForProblem('tree', 'Tìm tổ tiên chung LCA');
    expect(result).toContain('tree_algorithms');
  });

  it('should match category matching topicId directly', () => {
    const result = getTopicIdsForProblem('algorithmic_number_theory', 'Một bài toán số học');
    expect(result).toContain('algorithmic_number_theory');
  });

  it('should fallback to programming_cpp when no match is found', () => {
    const result = getTopicIdsForProblem('random_nonexistent', 'Some weird problem');
    expect(result).toContain('programming_cpp');
  });
});
