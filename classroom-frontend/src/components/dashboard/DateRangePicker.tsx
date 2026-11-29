import React, { useState, useRef, useEffect } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react';

interface DateRangePickerProps {
  startDate: Date | null;
  endDate: Date | null;
  onChange: (start: Date | null, end: Date | null) => void;
}

export const DateRangePicker: React.FC<DateRangePickerProps> = ({
  startDate,
  endDate,
  onChange,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [currentMonth, setCurrentMonth] = useState(() => {
    const d = startDate || new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [hoverDate, setHoverDate] = useState<Date | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const getDaysInMonth = (date: Date) => {
    const year = date.getFullYear();
    const month = date.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    
    const days: (Date | null)[] = [];
    
    for (let i = 0; i < (firstDay === 0 ? 6 : firstDay - 1); i++) {
      days.push(null);
    }
    
    for (let day = 1; day <= daysInMonth; day++) {
      days.push(new Date(year, month, day));
    }
    
    return days;
  };

  const handlePrevMonth = () => {
    setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1));
  };

  const handleDayClick = (day: Date) => {
    if (startDate && !endDate) {
      if (day < startDate) {
        onChange(day, startDate);
      } else {
        onChange(startDate, day);
      }
    } else {
      onChange(day, null);
    }
  };

  const isSelected = (day: Date) => {
    if (!day) return false;
    const cleanDay = new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime();
    const cleanStart = startDate ? new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate()).getTime() : null;
    const cleanEnd = endDate ? new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate()).getTime() : null;

    if (cleanStart && cleanDay === cleanStart) return true;
    if (cleanEnd && cleanDay === cleanEnd) return true;
    return false;
  };

  const isInRange = (day: Date) => {
    if (!day || !startDate) return false;
    const cleanDay = new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime();
    const cleanStart = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate()).getTime();

    if (endDate) {
      const cleanEnd = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate()).getTime();
      return cleanDay > cleanStart && cleanDay < cleanEnd;
    }

    if (hoverDate) {
      const cleanHover = new Date(hoverDate.getFullYear(), hoverDate.getMonth(), hoverDate.getDate()).getTime();
      if (cleanHover > cleanStart) {
        return cleanDay > cleanStart && cleanDay < cleanHover;
      }
    }

    return false;
  };

  const formatDate = (date: Date) => {
    if (!date) return '';
    return date.toLocaleDateString('vi-VN', { month: 'short', day: 'numeric' });
  };

  const days = getDaysInMonth(currentMonth);
  const weekDays = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

  return (
    <div className="relative inline-block text-left" ref={containerRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2.5 px-4.5 py-2.5 bg-white border border-stone-200/80 text-stone-700 text-xs font-bold rounded-xl shadow-sm hover:border-stone-300 active:scale-98 transition-all shrink-0 cursor-pointer"
      >
        <CalendarIcon className="w-3.5 h-3.5 text-stone-500" />
        <span>
          {startDate ? (
            <>
              {formatDate(startDate)}
              {endDate ? ` - ${formatDate(endDate)}` : ''}
            </>
          ) : (
            'Tất cả thời gian'
          )}
        </span>
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 z-50 w-72 bg-white border border-stone-200 rounded-2xl shadow-xl p-4 animate-in fade-in zoom-in-95 duration-150">
          <div className="flex items-center justify-between mb-4">
            <button
              onClick={handlePrevMonth}
              className="p-1.5 hover:bg-stone-100 rounded-lg transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4 text-stone-600" />
            </button>
            <span className="text-xs font-bold text-stone-850">
              {currentMonth.toLocaleDateString('vi-VN', { month: 'long', year: 'numeric' })}
            </span>
            <button
              onClick={handleNextMonth}
              className="p-1.5 hover:bg-stone-100 rounded-lg transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4 text-stone-600" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-y-1 text-center mb-1">
            {weekDays.map((wd, i) => (
              <span key={i} className="text-[10px] font-bold text-stone-400">
                {wd}
              </span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-y-1">
            {days.map((day, idx) => {
              if (!day) return <div key={idx} />;

              const isStart = startDate && day.toDateString() === startDate.toDateString();
              const selected = isSelected(day);
              const inRange = isInRange(day);

              return (
                <button
                  key={idx}
                  onClick={() => handleDayClick(day)}
                  onMouseEnter={() => !endDate && setHoverDate(day)}
                  onMouseLeave={() => setHoverDate(null)}
                  className={`h-8 w-8 text-xs font-semibold rounded-lg flex items-center justify-center transition-all relative cursor-pointer ${
                    selected
                      ? 'bg-blue-600 text-white shadow-sm font-bold scale-105 z-10'
                      : inRange
                      ? 'bg-blue-50 text-blue-700 rounded-none'
                      : 'hover:bg-stone-100 text-stone-700'
                  }`}
                >
                  {day.getDate()}
                  {isStart && !endDate && (
                    <span className="absolute bottom-1 w-1 h-1 bg-white rounded-full" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
