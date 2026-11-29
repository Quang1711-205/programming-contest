import { TopicConfig } from '../interfaces/recommendation.interface';

export const TOPIC_CONFIG: Record<string, TopicConfig> = {
  programming_cpp: {
    id: 'programming_cpp',
    name: 'Lập trình cơ bản & Cú pháp',
    level: 0,
    description: 'Thành thạo ngôn ngữ lập trình cơ bản, các cú pháp cấu trúc rẽ nhánh, vòng lặp, hàm và kỹ năng lập trình cơ sở.',
    coreIdea: 'Programming Syntax, Basic Containers, Fast I/O, Basic Recursion',
    prerequisites: [],
    requiredPoints: 3.0,
    aliases: ['c++', 'cpp', 'stl', 'hàm', 'con trỏ', 'vector', 'pair', 'tuple', 'nhập xuất nhanh'],
    fallbackKeywords: ['cú pháp', 'nhập xuất', 'độ phức tạp', 'big-o'],
    subtopics: ['Cú pháp lập trình cơ bản', 'Cấu trúc rẽ nhánh & Vòng lặp', 'Các hàm & Thư viện chuẩn', 'Mảng & Kiểu dữ liệu cấu trúc', 'Tối ưu hóa Nhập/Xuất nhanh']
  },
  linear_data_structures: {
    id: 'linear_data_structures',
    name: 'Cấu trúc dữ liệu tuyến tính',
    level: 1,
    description: 'Cấu trúc dữ liệu mảng, danh sách liên kết, ngăn xếp, hàng đợi và hàng đợi hai đầu.',
    coreIdea: 'Arrays, Linked List, Stack, Queue, Deque, Monotonic Queue',
    prerequisites: [{ topicId: 'programming_cpp', minMastery: 0.5 }],
    requiredPoints: 4.5,
    aliases: ['mảng', 'array', 'dãy số', 'danh sách liên kết', 'linked list', 'stack', 'queue', 'ngăn xếp', 'hàng đợi', 'deque', 'hàng đợi hai đầu', 'monotonic queue', 'stack đơn điệu', 'largest rectangle'],
    fallbackKeywords: ['node', 'con trỏ liên kết', 'ngoặc', 'bracket', 'đơn điệu', 'hàng đợi 2 đầu', 'đặc trưng', 'dãy số', 'trung bình'],
    subtopics: ['Mảng tĩnh & Mảng động', 'Danh sách liên kết đơn/đôi', 'Ngăn xếp (Stack - LIFO) & Hàng đợi (Queue - FIFO)', 'Hàng đợi hai đầu (Deque)', 'Ngăn xếp / Hàng đợi đơn điệu (Monotonic)']
  },
  array_string_techniques: {
    id: 'array_string_techniques',
    name: 'Kỹ thuật mảng & Chuỗi',
    level: 1,
    description: 'Các kỹ thuật cơ sở xử lý mảng và chuỗi: hai con trỏ, cửa sổ trượt, mảng cộng dồn, mảng hiệu và ma trận.',
    coreIdea: 'Two Pointers, Sliding Window, Prefix Sum, Difference Array, Strings, Matrix',
    prerequisites: [{ topicId: 'programming_cpp', minMastery: 0.5 }],
    requiredPoints: 4.5,
    aliases: ['xâu', 'chuỗi', 'string', 'ký tự', 'ma trận', 'matrix', 'mảng 2d', 'lưới', 'tiền tố', 'prefix', 'cộng dồn', 'tổng tiền tố', 'mảng hiệu', 'hai con trỏ', 'two pointers', 'two_pointers', 'sliding window', 'cửa sổ trượt'],
    fallbackKeywords: ['nguyên âm', 'phụ âm', 'palindrom', 'đối xứng', '2d', 'xoay ma trận', 'tổng đoạn', 'con trỏ', 'hai con trỏ', 'cửa sổ trượt'],
    subtopics: ['Xử lý chuỗi ký tự cơ bản', 'Ma trận & Lưới tọa độ 2D', 'Kỹ thuật Hai con trỏ (Two Pointers)', 'Kỹ thuật Cửa sổ trượt (Sliding Window)', 'Tổng tiền tố (Prefix Sum) & Mảng hiệu (Difference Array)']
  },
  divide_conquer_searching: {
    id: 'divide_conquer_searching',
    name: 'Chia để trị & Tìm kiếm',
    level: 2,
    description: 'Thuật toán sắp xếp nâng cao, chặt nhị phân trên mảng đã sắp xếp và không gian đáp án.',
    coreIdea: 'Quick Sort, Merge Sort, Binary Search on Answer',
    prerequisites: [{ topicId: 'linear_data_structures', minMastery: 0.5 }],
    requiredPoints: 4.5,
    aliases: ['sắp xếp', 'sorting', 'sort', 'nhị phân', 'binary', 'chặt nhị phân', 'binary_search', 'chia để trị', 'divide and conquer', 'divide_conquer'],
    fallbackKeywords: ['cmp', 'comparator', 'lower_bound', 'upper_bound', 'chặt nhị phân'],
    subtopics: ['Thuật toán Sắp xếp (Quick Sort, Merge Sort)', 'Tùy biến bộ so sánh (Comparator)', 'Chặt nhị phân trên mảng', 'Tìm kiếm nhị phân trên không gian đáp án', 'Tư duy Chia để trị (Divide & Conquer)']
  },
  backtracking_state_search: {
    id: 'backtracking_state_search',
    name: 'Duyệt & Tìm kiếm trạng thái',
    level: 2,
    description: 'Duyệt đệ quy, kỹ thuật quay lui sinh cấu hình tổ hợp và tối ưu hóa bằng bitmask.',
    coreIdea: 'Recursion, Backtracking, Bit Manipulation, Bitmask',
    prerequisites: [{ topicId: 'programming_cpp', minMastery: 0.5 }],
    requiredPoints: 4.5,
    aliases: ['đệ quy', 'quay lui', 'backtracking', 'thao tác bit', 'bitmask', 'bit manipulation', 'bit_manipulation'],
    fallbackKeywords: ['sinh hoán vị', 'tổ hợp', 'bitmask', 'nhị phân'],
    subtopics: ['Duyệt đệ quy & Nhánh cận', 'Thuật toán Quay lui (Backtracking)', 'Sinh hoán vị, tổ hợp, tập con', 'Toán tử Bitwise & Thao tác Bit', 'Biểu diễn tập hợp bằng Trạng thái Bit (Bitmask)']
  },
  greedy_ternary_search: {
    id: 'greedy_ternary_search',
    name: 'Tham lam & Tìm cực trị',
    level: 2,
    description: 'Chiến lược tối ưu hóa tham lam và tìm kiếm tam phân để xác định cực trị của hàm đơn điệu.',
    coreIdea: 'Greedy Choice, Local Optimum, Ternary Search',
    prerequisites: [{ topicId: 'linear_data_structures', minMastery: 0.5 }],
    requiredPoints: 4.0,
    aliases: ['tham lam', 'greedy', 'ternary search', 'tam phân', 'tìm cực trị'],
    fallbackKeywords: ['tối ưu cục bộ', 'tam phân', 'activity selection', 'huffman'],
    subtopics: ['Chiến lược Lựa chọn Tham lam (Greedy Choice)', 'Bài toán chọn hoạt động & Lập lịch công việc', 'Mã hóa Huffman & Nén dữ liệu', 'Tìm kiếm tam phân (Ternary Search) trên hàm số']
  },
  nonlinear_data_structures: {
    id: 'nonlinear_data_structures',
    name: 'Cấu trúc dữ liệu phi tuyến tính',
    level: 3,
    description: 'Các cấu trúc dữ liệu Set, Map, Heap và tập hợp rời nhau (DSU).',
    coreIdea: 'Hash Table, Balanced Trees, Priority Queue, Union-Find',
    prerequisites: [{ topicId: 'linear_data_structures', minMastery: 0.6 }],
    requiredPoints: 4.5,
    aliases: ['set', 'map', 'unique', 'map_set', 'multiset', 'heap', 'priority queue', 'hàng đợi ưu tiên', 'dsu', 'disjoint set', 'hợp nhất'],
    fallbackKeywords: ['tập hợp', 'tần suất', 'phân biệt', 'ánh xạ', 'ưu tiên', 'tập hợp rời rạc', 'hợp nhất'],
    subtopics: ['Bảng băm (Hash Table) & Ánh xạ', 'Cấu trúc Set & Map trong STL', 'Hàng đợi ưu tiên (Priority Queue - Binary Heap)', 'Tập hợp rời nhau (DSU - Disjoint Set Union)', 'Tối ưu gộp theo rank và nén đường đi']
  },
  advanced_data_structures: {
    id: 'advanced_data_structures',
    name: 'Cấu trúc dữ liệu nâng cao',
    level: 3,
    description: 'Bảng thưa và các cấu trúc cây BIT, Segment Tree hỗ trợ truy vấn và cập nhật đoạn động.',
    coreIdea: 'Sparse Table, Fenwick Tree, Segment Tree, Lazy Propagation, Mo\'s Algorithm',
    prerequisites: [{ topicId: 'array_string_techniques', minMastery: 0.6 }],
    requiredPoints: 5.0,
    aliases: ['sparse table', 'bảng thưa', 'fenwick', 'bit', 'fenwick tree', 'segment tree', 'st', 'segtree', 'lazy propagation', 'phân rã căn', 'mo algorithm', 'thuật toán mo'],
    fallbackKeywords: ['rmq', 'truy vấn điểm', 'truy vấn đoạn', 'lazy propagation', 'căn bậc hai'],
    subtopics: ['Bảng thưa (Sparse Table) giải RMQ trong O(1)', 'Fenwick Tree (BIT) cập nhật điểm, tính tổng đoạn', 'Segment Tree (Cây phân đoạn) cơ bản', 'Cập nhật đoạn bằng Lazy Propagation', 'Phân rã căn (SQRT Decomposition) & Thuật toán Mo']
  },
  basic_graph_algorithms: {
    id: 'basic_graph_algorithms',
    name: 'Giải thuật Đồ thị cơ bản',
    level: 4,
    description: 'Biểu diễn đồ thị, duyệt đồ thị BFS/DFS, kiểm tra tính liên thông, cầu-khớp, thứ tự topo và cây khung nhỏ nhất.',
    coreIdea: 'Graph Representation, DFS, BFS, Connectivity, Bridges/Articulation, Topological Sort, MST',
    prerequisites: [{ topicId: 'linear_data_structures', minMastery: 0.6 }],
    requiredPoints: 4.5,
    aliases: ['dfs', 'bfs', 'loang', 'duyệt đồ thị', 'thành phần liên thông', 'liên thông', 'bipartite', 'hai phía', 'topo', 'topological', 'mst', 'cây khung', 'kruskal', 'prim'],
    fallbackKeywords: ['connectivity', 'loang đồ thị', 'phụ thuộc', 'khung nhỏ nhất', 'scc', 'cầu khớp', 'tarjan'],
    subtopics: ['Biểu diễn đồ thị (Danh sách kề, Ma trận kề)', 'Duyệt đồ thị bằng DFS & BFS', 'Đếm thành phần liên thông & Đồ thị hai phía', 'Tìm khớp (Cut-vertices) và cầu (Bridges) đồ thị', 'Thứ tự topo trên DAG & Tìm thành phần liên thông mạnh (SCC - Tarjan/Kosaraju)', 'Cây khung nhỏ nhất (MST - Kruskal, Prim)']
  },
  shortest_path_flow: {
    id: 'shortest_path_flow',
    name: 'Đường đi ngắn nhất & Luồng mạng',
    level: 5,
    description: 'Các thuật toán tìm đường đi ngắn nhất, lý thuyết luồng cực đại trong mạng và ghép cặp trên đồ thị hai phía.',
    coreIdea: 'Dijkstra, Bellman-Ford, Floyd-Warshall, Network Flow, Max Flow, Bipartite Matching',
    prerequisites: [
      { topicId: 'basic_graph_algorithms', minMastery: 0.6 },
      { topicId: 'nonlinear_data_structures', minMastery: 0.6 }
    ],
    requiredPoints: 5.0,
    aliases: ['ngắn nhất', 'shortest path', 'dijkstra', 'bellman', 'floyd', 'luồng cực đại', 'max flow', 'ghép cặp', 'bipartite matching', 'thuật toán kuhn'],
    fallbackKeywords: ['shortest path', 'dijkstra', 'bellman', 'floyd', 'dinic', 'ford-fulkerson', 'luồng cực đại'],
    subtopics: ['Đường đi ngắn nhất đơn nguồn (Dijkstra, Bellman-Ford)', 'Đường đi ngắn nhất mọi cặp đỉnh (Floyd-Warshall)', 'Lý thuyết luồng cực đại trong mạng (Ford-Fulkerson, Dinic)', 'Ghép cặp cực đại trên đồ thị hai phía (Kuhn / Bipartite Matching)']
  },
  tree_algorithms: {
    id: 'tree_algorithms',
    name: 'Giải thuật trên cấu trúc Cây',
    level: 5,
    description: 'Duyệt cây, kỹ thuật phẳng hóa cây bằng Euler Tour và tìm tổ tiên chung gần nhất (LCA).',
    coreIdea: 'Tree properties, Euler Tour, LCA, Binary Lifting',
    prerequisites: [{ topicId: 'basic_graph_algorithms', minMastery: 0.6 }],
    requiredPoints: 4.5,
    aliases: ['duyệt cây', 'euler tour', 'cây con', 'lca', 'binary lifting', 'tổ kiến', 'tổ tiên'],
    fallbackKeywords: ['euler tour', 'lca', 'binary lifting'],
    subtopics: ['Đặc trưng cấu trúc cây & Duyệt cây DFS/BFS', 'Phẳng hóa cây bằng kỹ thuật Euler Tour', 'Tổ tiên chung gần nhất (LCA) bằng Nhảy nhị phân (Binary Lifting)', 'Kỹ thuật Phân rã cây (Heavy-Light Decomposition - HLD)']
  },
  computational_geometry: {
    id: 'computational_geometry',
    name: 'Hình học tính toán',
    level: 5,
    description: 'Các bài toán liên quan đến đối tượng hình học phẳng như điểm, đường thẳng, đa giác, bao lồi và thuật toán quét đường.',
    coreIdea: 'Geometry coordinates, Vectors, Polygon area, Convex Hull, Sweep Line',
    prerequisites: [{ topicId: 'array_string_techniques', minMastery: 0.6 }],
    requiredPoints: 4.5,
    aliases: ['hình học', 'geometry', 'tọa độ', 'đa giác', 'bao lồi', 'convex hull', 'quét đường', 'sweep line'],
    fallbackKeywords: ['tọa độ', 'vectơ', 'bao lồi', 'sweep line', 'giao điểm'],
    subtopics: ['Điểm, Đường thẳng, Đoạn thẳng & Phép toán Vectơ', 'Đo diện tích đa giác & Kiểm tra điểm trong đa giác', 'Tìm bao lồi (Convex Hull - Thuật toán Graham/Andrew)', 'Kỹ thuật Quét đường (Sweep-line algorithm)']
  },
  dynamic_programming: {
    id: 'dynamic_programming',
    name: 'Quy hoạch động',
    level: 3,
    description: 'Chiến lược tối ưu quy hoạch động trên các cấu trúc mảng, cây, trạng thái bit và các kỹ thuật tối ưu nâng cao.',
    coreIdea: 'Memoization, Bottom-up DP, Tree DP, Bitmask DP, Digit DP, DP Optimizations',
    prerequisites: [{ topicId: 'backtracking_state_search', minMastery: 0.6 }],
    requiredPoints: 5.0,
    aliases: ['quy hoạch động', 'dp', 'knapsack', 'ba lô', 'lcs', 'lis', 'tree dp', 'dp trên cây', 'bitmask', 'trạng thái', 'digit', 'chữ số', 'tối ưu hóa quy hoạch động', 'convex hull trick', 'knuth optimization'],
    fallbackKeywords: ['leo cầu thang', 'độc lập trên cây', 'trạng thái bit', 'chữ số', 'convex hull trick', 'tối ưu bao lồi'],
    subtopics: ['Quy hoạch động cơ bản (Knapsack, LIS, LCS)', 'Quy hoạch động trên cây (Tree DP)', 'Quy hoạch động trạng thái (Bitmask DP) & Chữ số (Digit DP)', 'Tối ưu hóa quy hoạch động (Convex Hull Trick, Knuth, Chia để trị DP)']
  },
  advanced_string_algorithms: {
    id: 'advanced_string_algorithms',
    name: 'Xử lý chuỗi nâng cao',
    level: 4,
    description: 'Cấu trúc Trie, khớp chuỗi KMP/Z và các cấu trúc mảng hậu tố, tự động đơn hậu tố nâng cao.',
    coreIdea: 'Trie, Hashing, KMP, Z-algorithm, Suffix Array, Suffix Automaton',
    prerequisites: [{ topicId: 'array_string_techniques', minMastery: 0.6 }],
    requiredPoints: 5.0,
    aliases: ['trie', 'cây trie', 'hash chuỗi', 'kmp', 'z algorithm', 'suffix array', 'suffix automaton', 'aho-corasick'],
    fallbackKeywords: ['cây tiền tố', 'khớp chuỗi', 'hậu tố'],
    subtopics: ['Cây tiền tố (Trie) & So khớp từ điển', 'Mã băm chuỗi (String Hashing) bằng rolling hash', 'Thuật toán so khớp chuỗi KMP & Z-Algorithm', 'Cấu trúc nâng cao: Mảng hậu tố (Suffix Array), Tự động đơn hậu tố (Suffix Automaton)']
  },
  algorithmic_number_theory: {
    id: 'algorithmic_number_theory',
    name: 'Số học thuật toán',
    level: 2,
    description: 'Các bài toán cơ bản về số học: số nguyên tố, sàng số nguyên tố và phân tích thừa số.',
    coreIdea: 'Primes, Eratosthenes Sieve, Factorization',
    prerequisites: [{ topicId: 'programming_cpp', minMastery: 0.5 }],
    requiredPoints: 4.0,
    aliases: ['nguyên tố', 'prime', 'sàng', 'eratosthenes'],
    fallbackKeywords: ['snt', 'nguyên tố'],
    subtopics: ['Kiểm tra Số nguyên tố nhanh', 'Sàng số nguyên tố Eratosthenes', 'Phân tích thừa số nguyên tố', 'Ước chung lớn nhất (GCD) & Bội chung nhỏ nhất (LCM)']
  },
  modular_matrix_math: {
    id: 'modular_matrix_math',
    name: 'Đồng dư & Nhân ma trận',
    level: 3,
    description: 'Phép tính đồng dư modulo, nghịch đảo modulo và lũy thừa nhanh ma trận ứng dụng tính số Fibonacci hoặc hệ thức truy hồi tuyến tính.',
    coreIdea: 'Modular Arithmetic, Inverse Modulo, Binary Exponentiation, Matrix Multiplication',
    prerequisites: [
      { topicId: 'algorithmic_number_theory', minMastery: 0.6 },
      { topicId: 'array_string_techniques', minMastery: 0.5 }
    ],
    requiredPoints: 4.0,
    aliases: ['modulo', 'nghịch đảo', 'euclid mở rộng', 'lũy thừa', 'nhân ma trận'],
    fallbackKeywords: ['ucln', 'bcnn', 'lũy thừa ma trận'],
    subtopics: ['Số học Modulo & Nghịch đảo modulo (Euclid mở rộng)', 'Lũy thừa nhanh số học & Ma trận', 'Nhân ma trận & Giải hệ thức truy hồi trong O(log N)', 'Toán tổ hợp (Hoán vị, Chỉnh hợp, Kỳ vọng xác suất)']
  }
};
