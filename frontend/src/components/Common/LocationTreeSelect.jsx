import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, Check, Search, MapPin } from 'lucide-react';
import { getLocationPath } from '../../domain/partners-locations.js';

const LEVEL_META = {
  AREA: { label: 'Khu vực', badge: 'bg-slate-100 text-slate-700 border-slate-200' },
  SCHOOL: { label: 'Trường', badge: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  BRANCH: { label: 'Phân hiệu', badge: 'bg-amber-50 text-amber-700 border-amber-200' },
  FACILITY: { label: 'Cơ sở', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  ROOM: { label: 'Phòng', badge: 'bg-cyan-50 text-cyan-700 border-cyan-200' }
};

export default function LocationTreeSelect({
  locations = [],
  value = '',
  onChange,
  placeholder = '— Chọn địa điểm theo cấp —',
  emptyLabel = '— Bỏ chọn / Toàn dự án —',
  allowClear = true,
  leafOnly = false,
  ariaLabel = 'Chọn địa điểm'
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [collapsedIds, setCollapsedIds] = useState(() => new Set());
  const [popoverStyle, setPopoverStyle] = useState(null);
  const containerRef = useRef(null);
  const triggerRef = useRef(null);
  const searchRef = useRef(null);

  const activeNodes = useMemo(
    () => locations.filter((node) => node.active !== false),
    [locations]
  );

  const childrenMap = useMemo(() => {
    const map = new Map();
    for (const node of activeNodes) {
      const pid = node.parentId || null;
      if (!map.has(pid)) map.set(pid, []);
      map.get(pid).push(node);
    }
    return map;
  }, [activeNodes]);

  const selectedPath = useMemo(() => {
    if (!value) return [];
    return getLocationPath(value, activeNodes);
  }, [value, activeNodes]);

  const selectedNode = selectedPath.length > 0 ? selectedPath[selectedPath.length - 1] : null;

  // Compute matching node IDs + all their ancestors when searching
  const visibleNodeIds = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return null;

    const nodeMap = new Map(activeNodes.map((n) => [n.id, n]));
    const visible = new Set();

    for (const node of activeNodes) {
      const haystack = `${node.name} ${node.code || ''}`.toLowerCase();
      if (haystack.includes(trimmed)) {
        let cursor = node;
        while (cursor) {
          visible.add(cursor.id);
          cursor = cursor.parentId ? nodeMap.get(cursor.parentId) : null;
        }
      }
    }
    return visible;
  }, [activeNodes, query]);

  useEffect(() => {
    if (!open) return undefined;

    const updatePosition = () => {
      if (!triggerRef.current) return;
      const rect = triggerRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const openUpward = rect.height > 0 && spaceBelow < 290 && rect.top > spaceBelow;
      const width = Math.max(rect.width || 0, 320);
      const maxLeft = Math.max(8, window.innerWidth - width - 8);

      setPopoverStyle({
        position: 'fixed',
        left: `${Math.min(rect.left, maxLeft)}px`,
        width: `${Math.min(width, window.innerWidth - 16)}px`,
        top: openUpward ? undefined : `${rect.bottom + 4}px`,
        bottom: openUpward ? `${window.innerHeight - rect.top + 4}px` : undefined
      });
    };

    updatePosition();
    setTimeout(() => searchRef.current?.focus(), 0);

    const handleOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('resize', updatePosition);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('resize', updatePosition);
    };
  }, [open]);

  const toggleCollapse = (nodeId) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(nodeId)) next.delete(nodeId);
      else next.add(nodeId);
      return next;
    });
  };

  const handleSelect = (nodeId) => {
    onChange(nodeId);
    setOpen(false);
    setQuery('');
  };

  const renderTree = (parentId = null, depth = 0) => {
    const children = (childrenMap.get(parentId) || []).filter(
      (node) => !visibleNodeIds || visibleNodeIds.has(node.id)
    );
    if (children.length === 0) return null;

    return children.map((node) => {
      const childList = childrenMap.get(node.id) || [];
      const hasChildren = childList.length > 0;
      const isSearching = Boolean(visibleNodeIds);
      const isCollapsed = !isSearching && collapsedIds.has(node.id);
      const isSelected = value === node.id;
      const isDisabled = leafOnly && hasChildren;
      const meta = LEVEL_META[node.levelType] || LEVEL_META.FACILITY;

      return (
        <div key={node.id} className={depth > 0 ? 'pl-3.5 ml-2 border-l border-slate-200' : ''}>
          <div
            onClick={() => {
              if (isDisabled) {
                toggleCollapse(node.id);
                return;
              }
              handleSelect(node.id);
            }}
            className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-xs cursor-pointer transition-colors ${
              isSelected
                ? 'bg-blue-50 text-blue-800 font-semibold'
                : isDisabled
                ? 'text-slate-600 hover:bg-slate-50 font-medium'
                : 'text-slate-800 hover:bg-slate-100'
            }`}
          >
            <div className="flex items-center gap-1.5 min-w-0">
              {hasChildren ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleCollapse(node.id);
                  }}
                  className="p-0.5 rounded hover:bg-slate-200 text-slate-500 shrink-0"
                  aria-label="Thu gọn hoặc mở rộng nhánh"
                >
                  {isCollapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
              ) : (
                <span className="w-4 h-4 flex items-center justify-center shrink-0">
                  <span className={`w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-blue-600' : 'bg-emerald-500'}`} />
                </span>
              )}

              <span className={`px-1.5 py-0.5 rounded border text-[10px] font-medium shrink-0 ${meta.badge}`}>
                {meta.label}
              </span>
              <span className="truncate">{node.name}</span>
            </div>

            {isSelected && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
          </div>

          {hasChildren && !isCollapsed && (
            <div className="mt-0.5 space-y-0.5">{renderTree(node.id, depth + 1)}</div>
          )}
        </div>
      );
    });
  };

  const selectedMeta = selectedNode ? LEVEL_META[selectedNode.levelType] : null;

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel}
        onClick={() => setOpen((prev) => !prev)}
        className="w-full flex items-center justify-between gap-2 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-left text-xs hover:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          {selectedNode ? (
            <>
              {selectedMeta && (
                <span className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold shrink-0 ${selectedMeta.badge}`}>
                  {selectedMeta.label}
                </span>
              )}
              <span className="truncate font-medium text-slate-900">
                {selectedPath.map((n) => n.name).join(' › ')}
              </span>
            </>
          ) : (
            <span className="truncate text-slate-500">{placeholder}</span>
          )}
        </div>
        <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
      </button>

      {open && (
        <div
          style={popoverStyle || undefined}
          className="z-[70] rounded-xl border border-slate-200 bg-white shadow-xl p-2 space-y-2"
        >
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              ref={searchRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm theo xã, trường, phân hiệu, điểm..."
              className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="max-h-60 overflow-y-auto space-y-1 pr-0.5">
            {allowClear && !query.trim() && (
              <div
                onClick={() => handleSelect('')}
                className={`flex items-center justify-between px-2 py-1.5 rounded-lg text-xs cursor-pointer ${
                  !value ? 'bg-blue-50 text-blue-700 font-semibold' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <span>{emptyLabel}</span>
                {!value && <Check className="w-3.5 h-3.5 text-blue-600" />}
              </div>
            )}

            {renderTree(null, 0) || (
              <div className="py-4 text-center text-xs text-slate-400">
                Không tìm thấy địa điểm phù hợp.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
