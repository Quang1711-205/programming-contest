export interface TargetCompetency {
  topicId: string;
  weight: number;
}

export interface TargetGoal {
  id: string;
  title: string;
  description: string;
  maxLevel: number;
  requiredCompetencies: TargetCompetency[];
}

export const TARGET_GOALS: TargetGoal[] = [
  {
    id: 'algo_foundation',
    title: 'Nền tảng Thuật toán (Cấp độ 0 - 3)',
    description: 'Thành thạo lập trình C++ cơ bản, các cấu trúc dữ liệu và giải thuật nền tảng (C++ STL, Cấu trúc dữ liệu tuyến tính, Kỹ thuật mảng & chuỗi, Tìm kiếm nhị phân, DSU, Segment Tree, Số học,...).',
    maxLevel: 3,
    requiredCompetencies: [
      { topicId: 'programming_cpp', weight: 1 },
      { topicId: 'linear_data_structures', weight: 1 },
      { topicId: 'array_string_techniques', weight: 1 },
      { topicId: 'divide_conquer_searching', weight: 2 },
      { topicId: 'backtracking_state_search', weight: 2 },
      { topicId: 'greedy_ternary_search', weight: 2 },
      { topicId: 'algorithmic_number_theory', weight: 2 },
      { topicId: 'nonlinear_data_structures', weight: 3 },
      { topicId: 'advanced_data_structures', weight: 3 },
      { topicId: 'modular_matrix_math', weight: 3 },
    ]
  },
  {
    id: 'national_olympiad',
    title: 'Học sinh giỏi & Olympic (Cấp độ 0 - 6)',
    description: 'Trang bị kiến thức trung - cao cấp để tự tin tham dự kỳ thi Học sinh giỏi Quốc gia (VNOI), Olympic Tin học Sinh viên khối chuyên tin và Siêu cúp.',
    maxLevel: 6,
    requiredCompetencies: [
      { topicId: 'programming_cpp', weight: 1 },
      { topicId: 'linear_data_structures', weight: 1 },
      { topicId: 'array_string_techniques', weight: 1 },
      { topicId: 'divide_conquer_searching', weight: 1 },
      { topicId: 'backtracking_state_search', weight: 1 },
      { topicId: 'greedy_ternary_search', weight: 1 },
      { topicId: 'algorithmic_number_theory', weight: 1 },
      { topicId: 'nonlinear_data_structures', weight: 2 },
      { topicId: 'advanced_data_structures', weight: 2 },
      { topicId: 'modular_matrix_math', weight: 2 },
      { topicId: 'basic_graph_algorithms', weight: 3 },
      { topicId: 'shortest_path_flow', weight: 3 },
      { topicId: 'tree_algorithms', weight: 3 },
      { topicId: 'computational_geometry', weight: 3 },
      { topicId: 'dynamic_programming', weight: 4 },
      { topicId: 'advanced_string_algorithms', weight: 4 },
    ]
  }
];
