import { PrismaClient, UserRole } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting database seeding...');

  const salt = await bcrypt.genSalt(10);
  const adminPasswordHash = await bcrypt.hash('admin123', salt);
  const teacherPasswordHash = await bcrypt.hash('teacher123', salt);

  const adminEmail = 'admin@arena.com';
  const existingAdmin = await prisma.user.findUnique({
    where: { email: adminEmail },
  });

  if (!existingAdmin) {
    const admin = await prisma.user.create({
      data: {
        email: adminEmail,
        password: adminPasswordHash,
        name: 'Hệ thống Admin',
        role: UserRole.ADMIN,
      },
    });
    console.log(`✅ Admin account created: ${admin.email}`);
  } else {
    console.log(`ℹ️ Admin account already exists: ${adminEmail}`);
  }

  const teacherEmail = 'teacher@arena.com';
  const existingTeacher = await prisma.user.findUnique({
    where: { email: teacherEmail },
  });

  if (!existingTeacher) {
    const teacher = await prisma.user.create({
      data: {
        email: teacherEmail,
        password: teacherPasswordHash,
        name: 'Giáo viên Chủ nhiệm',
        role: UserRole.TEACHER,
      },
    });
    console.log(`✅ Teacher account created: ${teacher.email}`);
  } else {
    console.log(`ℹ️ Teacher account already exists: ${teacherEmail}`);
  }

  console.log('🩹 Healing subtopics for existing problems...');
  const problems = await prisma.contestProblem.findMany();
  console.log(`Found ${problems.length} problems in database.`);

  let updatedCount = 0;
  for (const p of problems) {
    if (!p.category) continue;

    let newSubtopic = p.subtopic;
    const titleLower = (p.title || '').toLowerCase();
    const descLower = (p.description || '').toLowerCase();
    const combined = `${titleLower} ${descLower}`;

    if (p.category === 'programming_cpp') {
      if (combined.includes('ios_base') || combined.includes('fast i/o') || combined.includes('nhập xuất nhanh') || combined.includes('nhập nhanh') || combined.includes('xuất nhanh')) {
        newSubtopic = 'Tối ưu hóa Nhập/Xuất nhanh';
      } else if (combined.includes('mảng') || combined.includes('array') || combined.includes('dãy số') || combined.includes('struct') || combined.includes('cấu trúc')) {
        newSubtopic = 'Mảng & Kiểu dữ liệu cấu trúc';
      } else if (combined.includes('hàm') || combined.includes('function') || combined.includes('stl') || combined.includes('vector') || combined.includes('pair') || combined.includes('tuple') || combined.includes('sort') || combined.includes('min') || combined.includes('max')) {
        newSubtopic = 'Các hàm & Thư viện chuẩn';
      } else if (combined.includes('vòng lặp') || combined.includes('lặp') || combined.includes('for') || combined.includes('while') || combined.includes('if') || combined.includes('else') || combined.includes('nếu') || combined.includes('rẽ nhánh') || combined.includes('so sánh') || combined.includes('điều kiện')) {
        newSubtopic = 'Cấu trúc rẽ nhánh & Vòng lặp';
      } else {
        newSubtopic = 'Cú pháp lập trình cơ bản';
      }
    } else if (p.category === 'linear_data_structures') {
      if (combined.includes('danh sách liên kết') || combined.includes('linked list') || combined.includes('dslk') || combined.includes('node') || combined.includes('con trỏ')) {
        newSubtopic = 'Danh sách liên kết đơn/đôi';
      } else if (combined.includes('ngăn xếp') || combined.includes('stack')) {
        newSubtopic = combined.includes('đơn điệu') || combined.includes('monotonic')
          ? 'Ngăn xếp / Hàng đợi đơn điệu (Monotonic)'
          : 'Ngăn xếp (Stack - LIFO) & Hàng đợi (Queue - FIFO)';
      } else if (combined.includes('hàng đợi') || combined.includes('queue')) {
        newSubtopic = combined.includes('đơn điệu') || combined.includes('monotonic')
          ? 'Ngăn xếp / Hàng đợi đơn điệu (Monotonic)'
          : (combined.includes('hai đầu') || combined.includes('deque') ? 'Hàng đợi hai đầu (Deque)' : 'Ngăn xếp (Stack - LIFO) & Hàng đợi (Queue - FIFO)');
      } else {
        newSubtopic = 'Mảng tĩnh & Mảng động';
      }
    } else if (p.category === 'array_string_techniques') {
      if (combined.includes('chuỗi') || combined.includes('xâu') || combined.includes('ký tự') || combined.includes('string') || combined.includes('char') || combined.includes('đối xứng') || combined.includes('palindrome') || combined.includes('từ')) {
        newSubtopic = 'Xử lý chuỗi ký tự cơ bản';
      } else if (combined.includes('ma trận') || combined.includes('matrix') || combined.includes('2d') || combined.includes('lưới') || combined.includes('xoắn ốc')) {
        newSubtopic = 'Ma trận & Lưới tọa độ 2D';
      } else if (combined.includes('hai con trỏ') || combined.includes('two pointers') || combined.includes('cặp số')) {
        newSubtopic = 'Kỹ thuật Hai con trỏ (Two Pointers)';
      } else if (combined.includes('cửa sổ trượt') || combined.includes('sliding window')) {
        newSubtopic = 'Kỹ thuật Cửa sổ trượt (Sliding Window)';
      } else if (combined.includes('tiền tố') || combined.includes('prefix') || combined.includes('cộng dồn') || combined.includes('mảng hiệu') || combined.includes('range sum')) {
        newSubtopic = 'Tổng tiền tố (Prefix Sum) & Mảng hiệu (Difference Array)';
      } else {
        newSubtopic = 'Xử lý chuỗi ký tự cơ bản';
      }
    } else if (p.category === 'divide_conquer_searching') {
      if (combined.includes('sắp xếp') || combined.includes('sort') || combined.includes('thứ tự')) {
        newSubtopic = 'Thuật toán Sắp xếp (Quick Sort, Merge Sort)';
      } else if (combined.includes('bộ so sánh') || combined.includes('comparator') || combined.includes('cmp')) {
        newSubtopic = 'Tùy biến bộ so sánh (Comparator)';
      } else if (combined.includes('chặt nhị phân') || combined.includes('binary search') || combined.includes('tìm kiếm nhị phân')) {
        newSubtopic = combined.includes('đáp án') || combined.includes('kết quả') || combined.includes('bò') || combined.includes('cows')
          ? 'Tìm kiếm nhị phân trên không gian đáp án'
          : 'Chặt nhị phân trên mảng';
      } else if (combined.includes('chia để trị') || combined.includes('divide')) {
        newSubtopic = 'Tư duy Chia để trị (Divide & Conquer)';
      } else {
        newSubtopic = 'Chặt nhị phân trên mảng';
      }
    } else if (p.category === 'backtracking_state_search') {
      if (combined.includes('quay lui') || combined.includes('backtracking')) {
        newSubtopic = 'Thuật toán Quay lui (Backtracking)';
      } else if (combined.includes('hoán vị') || combined.includes('tổ hợp') || combined.includes('tập con') || combined.includes('sinh')) {
        newSubtopic = 'Sinh hoán vị, tổ hợp, tập con';
      } else if (combined.includes('bit') || combined.includes('bitwise')) {
        newSubtopic = combined.includes('mask') || combined.includes('trạng thái')
          ? 'Biểu diễn tập hợp bằng Trạng thái Bit (Bitmask)'
          : 'Toán tử Bitwise & Thao tác Bit';
      } else {
        newSubtopic = 'Duyệt đệ quy & Nhánh cận';
      }
    } else if (p.category === 'algorithmic_number_theory') {
      if (combined.includes('sàng') || combined.includes('sieve') || combined.includes('eratosthenes')) {
        newSubtopic = 'Sàng số nguyên tố Eratosthenes';
      } else if (combined.includes('phân tích') || combined.includes('thừa số')) {
        newSubtopic = 'Phân tích thừa số nguyên tố';
      } else if (combined.includes('ước chung') || combined.includes('gcd') || combined.includes('lcm') || combined.includes('ucln') || combined.includes('bcnn')) {
        newSubtopic = 'Ước chung lớn nhất (GCD) & Bội chung nhỏ nhất (LCM)';
      } else {
        newSubtopic = 'Kiểm tra Số nguyên tố nhanh';
      }
    }

    if (newSubtopic !== p.subtopic) {
      await prisma.contestProblem.update({
        where: { id: p.id },
        data: { subtopic: newSubtopic },
      });
      updatedCount++;
    }
  }
  console.log('🤖 Seeding default AI Tools in AiToolRegistry...');
  await prisma.aiToolRegistry.upsert({
    where: { toolKey: 'GROUP_THEORY_NOTEBOOK' },
    update: {},
    create: {
      toolKey: 'GROUP_THEORY_NOTEBOOK',
      name: 'Sổ tay lý thuyết & Câu hỏi củng cố (Tổ chức/Nhóm)',
      description: 'Cá nhân hóa lý thuyết theo lỗi sai gần nhất, bài tập trắc nghiệm và câu hỏi gợi mở Socratic',
      isActive: false,
      configJson: JSON.stringify({
        maxRegenerate: 5,
        resetPolicy: 'HOURLY',
        resetIntervalHours: 1,
        timezone: 'Asia/Ho_Chi_Minh',
      }),
    },
  });

  await prisma.aiToolRegistry.upsert({
    where: { toolKey: 'POST_SUBMISSION_AI_FEEDBACK' },
    update: {},
    create: {
      toolKey: 'POST_SUBMISSION_AI_FEEDBACK',
      name: 'Nhận xét, chỉ ra lỗi sai & hướng dẫn sửa sau nộp bài',
      description: 'Phân tích dòng lỗi, nguyên nhân chi tiết và phương pháp sửa lỗi trực tiếp sau mỗi lần nộp bài qua Gemini',
      isActive: false,
      configJson: JSON.stringify({}),
    },
  });
  console.log('✅ AI Tools seeded successfully.');

  console.log('✨ Seeding finished successfully!');
}

main()
  .catch((e) => {
    console.error('❌ Seeding failed with error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
