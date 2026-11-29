import React from 'react';
import { Search, Plus, PanelLeft, ChevronRight, ChevronDown } from 'lucide-react';

export interface SidebarItem {
  id: string;
  title: string;
  badge?: string;
  subTitle?: string;
  icon?: React.ReactNode;
  isExpanded?: boolean;
  children?: SidebarItem[];
  actions?: React.ReactNode;
}

interface TeacherSidebarProps {
  title: string;
  count?: number;
  searchPlaceholder?: string;
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  onAddClick?: () => void;
  addTooltip?: string;
  customFilter?: React.ReactNode;
  items: SidebarItem[];
  selectedId?: string | null;
  onSelectItem: (item: SidebarItem) => void;
  onToggleExpand?: (itemId: string) => void;
  widthClass?: string;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  emptyText?: string;
}

const SidebarItemNode: React.FC<{
  item: SidebarItem;
  selectedId?: string | null;
  onSelectItem: (item: SidebarItem) => void;
  onToggleExpand?: (itemId: string) => void;
  depth?: number;
}> = ({ item, selectedId, onSelectItem, onToggleExpand, depth = 0 }) => {
  const isSelected = selectedId === item.id;
  const hasChildren = item.children && item.children.length > 0;

  return (
    <div className="space-y-0.5">
      <div
        onClick={() => onSelectItem(item)}
        className={`relative px-2.5 py-1.5 rounded-xl text-xs cursor-pointer flex items-center justify-between group ${
          isSelected
            ? 'bg-orange-500 text-white font-bold shadow-2xs'
            : 'text-stone-800 hover:bg-stone-200/50'
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0 flex-1 pr-1">
          {onToggleExpand ? (
            hasChildren ? (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleExpand(item.id);
                }}
                className={`p-0.5 hover:text-stone-900 cursor-pointer shrink-0 ${isSelected ? 'text-white' : 'text-stone-400'}`}
              >
                {item.isExpanded ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5" />
                )}
              </button>
            ) : (
              <span className="w-2.5 shrink-0 inline-block" />
            )
          ) : null}

          {item.icon}

          <div className="min-w-0 flex-1">
            <span className="truncate block font-bold text-xs" title={item.title}>
              {item.title}
            </span>
            {item.subTitle && (
              <span className={`text-[10px] font-mono font-medium block truncate ${isSelected ? 'text-orange-100' : 'text-stone-400'}`}>
                {item.subTitle}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0 ml-1">
          {item.badge && (
            <span
              className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold border ${
                isSelected ? 'bg-orange-600 text-white border-orange-400' : 'bg-white text-stone-600 border-stone-200'
              }`}
            >
              {item.badge}
            </span>
          )}
        </div>

        {item.actions && (
          <div
            className={`absolute right-1.5 top-1/2 -translate-y-1/2 hidden group-hover:flex items-center gap-1 px-1.5 py-0.5 rounded-lg border shadow-sm z-10 ${
              isSelected
                ? 'bg-orange-600 border-orange-400 text-white'
                : 'bg-white border-stone-200 text-stone-700'
            }`}
          >
            {item.actions}
          </div>
        )}
      </div>

      {hasChildren && item.isExpanded && (
        <div className="pl-1.5 ml-1 space-y-0.5 border-l border-stone-200/60 py-0.5">
          {item.children!.map((child) => (
            <SidebarItemNode
              key={child.id}
              item={child}
              selectedId={selectedId}
              onSelectItem={onSelectItem}
              onToggleExpand={onToggleExpand}
              depth={depth + 1}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export const TeacherSidebar: React.FC<TeacherSidebarProps> = ({
  title,
  count,
  searchPlaceholder = 'Tìm kiếm...',
  searchQuery = '',
  onSearchChange,
  onAddClick,
  addTooltip = 'Thêm mới',
  customFilter,
  items,
  selectedId,
  onSelectItem,
  onToggleExpand,
  widthClass = 'w-64',
  isCollapsed = false,
  onToggleCollapse,
  emptyText = 'Không tìm thấy dữ liệu.',
}) => {
  if (isCollapsed) {
    return (
      <div className="w-12 bg-[#f8f9fa] border-r border-stone-200/80 flex flex-col items-center py-3 shrink-0 z-20">
        {onToggleCollapse && (
          <button
            onClick={onToggleCollapse}
            className="p-2 text-stone-500 hover:text-orange-600 hover:bg-stone-200/60 rounded-xl transition-all cursor-pointer"
            title="Mở rộng danh sách (Expand Sidebar)"
          >
            <PanelLeft className="w-4 h-4 text-orange-600" />
          </button>
        )}
      </div>
    );
  }

  return (
    <aside className={`${widthClass} h-full max-h-full bg-white/95 border border-stone-200/80 rounded-xl shadow-lg flex flex-col shrink-0 select-none overflow-hidden`}>
      <div className="p-3 border-b border-stone-200/60 space-y-2 bg-stone-50/50 shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            {onToggleCollapse && (
              <button
                onClick={onToggleCollapse}
                className="p-1 hover:bg-stone-200/60 text-stone-500 rounded-lg transition-all cursor-pointer"
                title="Thu gọn Sidebar"
              >
                <PanelLeft className="w-3.5 h-3.5 text-stone-600" />
              </button>
            )}
            <span className="text-[10px] font-black uppercase tracking-wider text-stone-500 font-mono">
              {title} {count !== undefined && `(${count})`}
            </span>
          </div>

          {onAddClick && (
            <button
              onClick={onAddClick}
              className="p-1 bg-orange-50 hover:bg-orange-100 text-orange-700 rounded-lg border border-orange-200 text-xs font-bold transition-all cursor-pointer shadow-2xs"
              title={addTooltip}
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {onSearchChange && (
          <div className="relative">
            <Search className="w-3 h-3 text-stone-400 absolute left-2.5 top-2" />
            <input
              type="text"
              placeholder={searchPlaceholder}
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              className="w-full pl-7 pr-2.5 py-1 bg-white border border-stone-200/80 rounded-lg text-xs outline-none focus:border-orange-500 font-medium"
            />
          </div>
        )}

        {customFilter}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1">
        {items.length > 0 ? (
          items.map((item) => (
            <SidebarItemNode
              key={item.id}
              item={item}
              selectedId={selectedId}
              onSelectItem={onSelectItem}
              onToggleExpand={onToggleExpand}
            />
          ))
        ) : (
          <div className="p-6 text-center text-xs text-stone-400 italic">{emptyText}</div>
        )}
      </div>
    </aside>
  );
};
