import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../stores/authStore';
import { subjectService } from '../../services/subjectService';
import { User, LogOut } from 'lucide-react';

interface HeaderNavProps {
  activeTab?: 'home' | 'courses' | 'problems' | 'contests' | 'leaderboard' | 'roadmap' | 'groups';
  onTabChange?: (tab: 'home' | 'problems' | 'contests') => void;
}

export const HeaderNav: React.FC<HeaderNavProps> = ({ activeTab, onTabChange }) => {
  const navigate = useNavigate();
  const { isAuthenticated, role, user, student, logout } = useAuthStore();

  const initialCanAccess =
    role === 'ADMIN'
      ? true
      : role === 'TEACHER'
        ? Boolean(user?.canAccessCourses)
        : Boolean(student?.canAccessCourses);

  const [hasAvailableCourses, setHasAvailableCourses] = useState<boolean>(initialCanAccess);

  useEffect(() => {
    if (!isAuthenticated) {
      setHasAvailableCourses(false);
      return;
    }

    if (role === 'ADMIN') {
      setHasAvailableCourses(true);
      return;
    }

    if (role === 'TEACHER') {
      setHasAvailableCourses(Boolean(user?.canAccessCourses));
      return;
    }

    let isMounted = true;
    subjectService
      .getSubjects()
      .then((data) => {
        if (!isMounted) return;
        const list = (data || []).filter((s) => s.code !== 'DSA');
        const hasSubjects = list.length > 0;
        setHasAvailableCourses(hasSubjects);
        try {
          const studentStr = localStorage.getItem('student_user');
          if (studentStr) {
            const parsed = JSON.parse(studentStr);
            if (Boolean(parsed.canAccessCourses) !== hasSubjects) {
              parsed.canAccessCourses = hasSubjects;
              localStorage.setItem('student_user', JSON.stringify(parsed));
              useAuthStore.setState((state) => ({
                student: state.student ? { ...state.student, canAccessCourses: hasSubjects } : state.student,
              }));
            }
          }
        } catch (e) {}
      })
      .catch(() => {
        if (!isMounted) return;
        setHasAvailableCourses(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isAuthenticated, role, user?.id, user?.canAccessCourses, student?.id]);

  const canAccessCourses = isAuthenticated && hasAvailableCourses;

  const handleHomeClick = () => {
    if (onTabChange) {
      onTabChange('home');
    } else {
      navigate('/');
    }
  };

  const handleProblemsClick = () => {
    if (onTabChange) {
      onTabChange('problems');
    } else {
      navigate('/?tab=problems');
    }
  };

  const handleContestsClick = () => {
    if (onTabChange) {
      onTabChange('contests');
    } else {
      navigate('/?tab=contests');
    }
  };

  return (
    <header className="w-full px-6 py-4 flex items-center justify-between border-b border-stone-200/60 bg-[#f7f3eb]/45 backdrop-blur-md z-20 shadow-sm">
      <div
        onClick={handleHomeClick}
        className="flex items-center gap-2.5 select-none active:scale-95 transition-transform cursor-pointer"
      >
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-orange-500 to-red-600 flex items-center justify-center text-white shadow-md shadow-orange-500/25">
          <svg width="18" height="18" viewBox="0 0 20 20" fill="none">
            <polygon points="10,2 18,7 18,13 10,18 2,13 2,7" fill="white" opacity=".9" />
            <polygon points="10,5 15,8 15,12 10,15 5,12 5,8" fill="#f97316" />
          </svg>
        </div>
        <span className="font-sans font-black text-lg tracking-wider text-stone-900">
          Code<span className="text-orange-600 font-medium">Adapt</span>
        </span>
      </div>

      <nav className="hidden md:flex items-center gap-7">
        <button
          type="button"
          onClick={handleHomeClick}
          className={`font-sans text-xs font-bold uppercase tracking-wider pb-1 border-b-2 transition-all cursor-pointer border-none bg-transparent ${
            activeTab === 'home'
              ? 'border-orange-500 text-stone-900 font-black'
              : 'border-transparent text-stone-600 hover:text-stone-900'
          }`}
        >
          Trang chủ
        </button>

        {canAccessCourses && (
          <button
            type="button"
            onClick={() => navigate('/courses')}
            className={`font-sans text-xs font-bold uppercase tracking-wider pb-1 border-b-2 transition-all cursor-pointer border-none bg-transparent ${
              activeTab === 'courses'
                ? 'border-orange-500 text-stone-900 font-black'
                : 'border-transparent text-stone-600 hover:text-stone-900'
            }`}
          >
            Học phần
          </button>
        )}

        <button
          type="button"
          onClick={handleProblemsClick}
          className={`font-sans text-xs font-bold uppercase tracking-wider pb-1 border-b-2 transition-all cursor-pointer border-none bg-transparent ${
            activeTab === 'problems'
              ? 'border-orange-500 text-stone-900 font-black'
              : 'border-transparent text-stone-600 hover:text-stone-900'
          }`}
        >
          Danh sách bài
        </button>

        <button
          type="button"
          onClick={handleContestsClick}
          className={`font-sans text-xs font-bold uppercase tracking-wider pb-1 border-b-2 transition-all cursor-pointer border-none bg-transparent ${
            activeTab === 'contests'
              ? 'border-orange-500 text-stone-900 font-black'
              : 'border-transparent text-stone-600 hover:text-stone-900'
          }`}
        >
          Các kỳ thi
        </button>

        <button
          type="button"
          onClick={() => navigate('/leaderboard')}
          className={`font-sans text-xs font-bold uppercase tracking-wider pb-1 border-b-2 transition-all cursor-pointer border-none bg-transparent ${
            activeTab === 'leaderboard'
              ? 'border-orange-500 text-stone-900 font-black'
              : 'border-transparent text-stone-600 hover:text-stone-900'
          }`}
        >
          Bảng xếp hạng
        </button>

        <button
          type="button"
          onClick={() => {
            if (!isAuthenticated || role !== 'STUDENT') {
              navigate('/login');
            } else {
              navigate('/roadmap');
            }
          }}
          className={`font-sans text-xs font-bold uppercase tracking-wider pb-1 border-b-2 transition-all cursor-pointer border-none bg-transparent ${
            activeTab === 'roadmap'
              ? 'border-orange-500 text-stone-900 font-black'
              : 'border-transparent text-stone-600 hover:text-stone-900'
          }`}
        >
          Đồ thị tri thức
        </button>

        <button
          type="button"
          onClick={() => {
            if (role && role !== 'STUDENT') {
              navigate('/teacher/groups');
            } else {
              navigate('/groups');
            }
          }}
          className={`font-sans text-xs font-bold uppercase tracking-wider pb-1 border-b-2 transition-all cursor-pointer border-none bg-transparent ${
            activeTab === 'groups'
              ? 'border-orange-500 text-stone-900 font-black'
              : 'border-transparent text-stone-600 hover:text-stone-900'
          }`}
        >
          Tổ chức / Nhóm
        </button>
      </nav>

      <div className="flex items-center gap-4">
        {isAuthenticated ? (
          role === 'STUDENT' && student ? (
            <div className="group relative flex items-center gap-3.5 cursor-pointer py-1.5">
              <div className="flex items-center gap-3">
                <div className="hidden sm:flex flex-col text-right select-none">
                  <span className="text-xs font-bold text-stone-900">{student.name}</span>
                  <span className="text-[10px] font-semibold text-stone-500 uppercase tracking-wide">
                    ID: {student.sbd}
                  </span>
                </div>
                <div className="w-8 h-8 rounded-full bg-orange-100 border border-orange-250 flex items-center justify-center text-orange-600 transition-colors group-hover:bg-orange-200 shadow-sm">
                  <User className="w-4 h-4" />
                </div>
              </div>

              <div className="absolute right-0 top-full mt-1.5 w-40 bg-white border border-stone-200 rounded-xl shadow-xl opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-150 z-50 py-1.5">
                <button
                  type="button"
                  onClick={() => navigate('/profile')}
                  className="w-full text-left px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 hover:text-orange-600 flex items-center gap-2 transition-colors cursor-pointer border-none bg-transparent"
                >
                  <User className="w-3.5 h-3.5" />
                  Hồ sơ
                </button>
                <div className="border-t border-stone-100 my-1" />
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    navigate('/');
                  }}
                  className="w-full text-left px-4 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 flex items-center gap-2 transition-colors cursor-pointer border-none bg-transparent"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Đăng xuất
                </button>
              </div>
            </div>
          ) : user ? (
            <div className="flex items-center gap-3.5">
              <div className="hidden sm:flex flex-col text-right">
                <span className="text-xs font-bold text-stone-900">{user.name}</span>
                <span className="text-[10px] font-semibold text-stone-500 uppercase tracking-wide">{role}</span>
              </div>
              <button
                type="button"
                onClick={() => navigate(role === 'ADMIN' ? '/admin' : '/teacher')}
                className="px-4 py-2 bg-gradient-to-r from-orange-500 to-red-600 hover:opacity-95 text-white font-bold text-xs rounded-full cursor-pointer transition-all border-none shadow-sm"
              >
                Trang quản trị
              </button>
              <button
                type="button"
                onClick={() => {
                  logout();
                  navigate('/');
                }}
                className="p-2 hover:bg-stone-200/50 rounded-lg text-stone-500 hover:text-red-600 transition-colors cursor-pointer border-none bg-transparent"
                title="Đăng xuất"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : null
        ) : (
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="px-4 py-2 hover:bg-stone-200/40 text-stone-700 font-bold text-[13.2px] rounded-full cursor-pointer transition-all border border-stone-300 bg-transparent"
            >
              Đăng nhập
            </button>
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="bg-gradient-to-r from-orange-500 to-red-600 shadow-md shadow-orange-500/25 flex items-center gap-1 px-4 py-2 hover:scale-105 active:scale-95 text-white rounded-full text-[13.2px] font-black cursor-pointer transition-all border-none"
            >
              Đăng ký
            </button>
          </div>
        )}
      </div>
    </header>
  );
};
