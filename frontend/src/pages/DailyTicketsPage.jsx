import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Minus,
  Paperclip,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useFileViewer } from '../contexts/FileViewerContext.jsx';
import { useConfirm } from '../contexts/ConfirmContext.jsx';
import { isLeader as checkIsLeader } from '../domain/auth-rbac.js';
import {
  DAILY_TICKET_FILTERS,
  canManageDailyTicket,
  extractMentionQueryAtCursor,
  filterDailyTickets,
  normalizeMentionSearch,
  splitContentWithMentions
} from '../domain/daily-tickets.js';
import {
  DAILY_TASK_PRIORITIES,
  DAILY_TASK_PRIORITY_LABELS,
  DAILY_TASK_STATUS_LABELS
} from '../domain/daily-tasks.js';
import { prepareUploadedFilePayload, resolveFilePreviewUrl } from '../utils/fileStorage.js';
import { formatVnDateTime } from '../utils/biddingFormatters.js';
import {
  endOfDayDatetimeLocalVn,
  fromDatetimeLocalToIsoVn,
  nowDatetimeLocalVn
} from '../utils/dateTimeDefaults.js';
import DateTimeInput from '../components/Common/DateTimeInput.jsx';
import TaskAssigneeTabs from '../components/Common/TaskAssigneeTabs.jsx';
import UserAvatar from '../components/Common/UserAvatar.jsx';
import DailyHandoverDocsSection from '../components/DailyTasks/DailyHandoverDocsSection.jsx';
import PaginationBar from '../components/Common/PaginationBar.jsx';
import { usePagination } from '../hooks/usePagination.js';

const IMAGE_MIME_PREFIX = 'image/';
const IMAGE_EXT_REGEX = /\.(png|jpe?g|webp|gif|bmp|svg)$/i;
const EXCEL_EXT_REGEX = /\.(xlsx?|csv)$/i;
const PDF_EXT_REGEX = /\.pdf$/i;

const TICKET_ZOOM_LEVELS = Object.freeze([
  { pct: 50, colsCls: 'columns-2 sm:columns-4 lg:columns-6', pageSize: 36, cardPad: 'p-2.5', imgH: 'h-20', compact: true },
  { pct: 75, colsCls: 'columns-1 sm:columns-3 lg:columns-5', pageSize: 25, cardPad: 'p-3', imgH: 'h-24', compact: true },
  { pct: 100, colsCls: 'columns-1 sm:columns-2 lg:columns-4', pageSize: 12, cardPad: 'p-3.5', imgH: 'h-32', compact: false },
  { pct: 125, colsCls: 'columns-1 sm:columns-2 lg:columns-3', pageSize: 12, cardPad: 'p-4', imgH: 'h-40', compact: false }
]);
const DEFAULT_ZOOM_INDEX = 2; // 100% -> 4 columns, 12 items/page
const TICKET_PAGE_SIZE_OPTIONS = [12, 24, 36, 60];

function isImageAttachment(att) {
  if (!att) return false;
  if (typeof att.mimeType === 'string' && att.mimeType.toLowerCase().startsWith(IMAGE_MIME_PREFIX)) {
    return true;
  }
  return IMAGE_EXT_REGEX.test(String(att.fileName || ''));
}

function resolveAttachmentPreviewSrc(att) {
  if (!att) return '';
  const resolved = resolveFilePreviewUrl(att);
  if (resolved) return resolved;
  if (att.dataUrl) return att.dataUrl;
  if (att.storageRef && (att.storageRef.startsWith('http') || att.storageRef.startsWith('/'))) {
    return att.storageRef;
  }
  return '';
}

function renderFileTypeIcon(fileName) {
  const name = String(fileName || '');
  if (EXCEL_EXT_REGEX.test(name)) {
    return <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 shrink-0" />;
  }
  if (PDF_EXT_REGEX.test(name)) {
    return <FileText className="w-3.5 h-3.5 text-rose-600 shrink-0" />;
  }
  if (IMAGE_EXT_REGEX.test(name)) {
    return <ImageIcon className="w-3.5 h-3.5 text-blue-600 shrink-0" />;
  }
  return <FileText className="w-3.5 h-3.5 text-indigo-600 shrink-0" />;
}

const TASK_STATUS_BADGE_CLS = Object.freeze({
  backlog: 'bg-slate-100 text-slate-700 border-slate-200',
  in_progress: 'bg-amber-50 text-amber-800 border-amber-200',
  completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  cancelled: 'bg-rose-50 text-rose-700 border-rose-200'
});

function formatLinkedCreatorsSummary(linkedTasks, dailyTaskMap, userMap) {
  if (!Array.isArray(linkedTasks) || linkedTasks.length === 0) return '';
  const people = [];
  const seen = new Set();
  const pushName = (raw) => {
    const clean = String(raw || '').trim();
    if (!clean || seen.has(clean)) return;
    seen.add(clean);
    people.push(clean);
  };

  for (const lt of linkedTasks) {
    const fullTask = lt?.taskId && dailyTaskMap ? dailyTaskMap.get(lt.taskId) : null;
    const assigneeIds = Array.isArray(fullTask?.assigneeIds) && fullTask.assigneeIds.length > 0
      ? fullTask.assigneeIds
      : [fullTask?.assigneeId, fullTask?.secondaryAssigneeId].filter(Boolean);

    if (assigneeIds.length > 0) {
      assigneeIds.forEach((uid) => pushName(userMap?.get(uid)?.fullName || uid));
    } else {
      pushName(lt?.createdByName || 'Nhân sự');
    }
  }

  if (people.length === 0) return 'Nhân sự';
  if (people.length === 1) return people[0];
  return `${people[0]} và ${people.length - 1} người khác`;
}

export default function DailyTicketsPage({
  tickets = [],
  dailyTasks = [],
  users = [],
  loading = false,
  searchQuery = '',
  onRefreshTickets,
  onCreateTicket,
  onUpdateTicket,
  onDeleteTicket,
  onCreateTaskFromTicket
}) {
  const { currentUser } = useAuth();
  const { openFileViewer, openFile } = useFileViewer();
  const confirm = useConfirm();
  const isLeader = checkIsLeader(currentUser);
  const activeUsers = useMemo(
    () => (Array.isArray(users) ? users.filter((u) => u && u.active !== false) : []),
    [users]
  );
  const userMap = useMemo(
    () => new Map((Array.isArray(users) ? users : []).filter(Boolean).map((u) => [u.id, u])),
    [users]
  );
  const dailyTaskMap = useMemo(
    () => new Map((Array.isArray(dailyTasks) ? dailyTasks : []).filter(Boolean).map((t) => [t.id, t])),
    [dailyTasks]
  );

  const previewFile = useCallback(
    (file) => {
      if (typeof openFile === 'function') {
        openFile(file);
      } else if (typeof openFileViewer === 'function') {
        openFileViewer(file);
      }
    },
    [openFile, openFileViewer]
  );

  const [statusFilter, setStatusFilter] = useState(DAILY_TICKET_FILTERS.ALL);
  const [localSearch, setLocalSearch] = useState('');
  const [zoomIndex, setZoomIndex] = useState(DEFAULT_ZOOM_INDEX);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [uploadingDraftFiles, setUploadingDraftFiles] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const dragDepthRef = useRef(0);
  const boardContainerRef = useRef(null);
  const zoomConfig = TICKET_ZOOM_LEVELS[zoomIndex] || TICKET_ZOOM_LEVELS[DEFAULT_ZOOM_INDEX];

  // Create / Edit Ticket Modal (opened on button click, edit pencil, OR drag-drop / Ctrl+V)
  const [showTicketModal, setShowTicketModal] = useState(false);
  const [editingTicket, setEditingTicket] = useState(null);
  const [draftContent, setDraftContent] = useState('');
  const [draftAttachments, setDraftAttachments] = useState([]);
  const [draftMentionedUserIds, setDraftMentionedUserIds] = useState([]);
  const [mentionMatch, setMentionMatch] = useState(null); // { start, end, query }
  const [mentionActiveIdx, setMentionActiveIdx] = useState(0);
  const [savingTicket, setSavingTicket] = useState(false);
  const modalFileInputRef = useRef(null);
  const modalTextareaRef = useRef(null);

  const mentionCandidates = useMemo(() => {
    if (!mentionMatch) return [];
    const normQuery = normalizeMentionSearch(mentionMatch.query);
    return activeUsers.filter((u) => {
      if (!normQuery) return true;
      const normName = normalizeMentionSearch(u.fullName || '');
      const normUsername = normalizeMentionSearch(u.username || '');
      return normName.includes(normQuery) || normUsername.includes(normQuery);
    });
  }, [mentionMatch, activeUsers]);

  const handleDraftContentChange = (e) => {
    const nextVal = e.target.value;
    const cursorPos = e.target.selectionStart ?? nextVal.length;
    setDraftContent(nextVal);
    const match = extractMentionQueryAtCursor(nextVal, cursorPos);
    setMentionMatch(match);
    setMentionActiveIdx(0);
  };

  const handleSelectMentionUser = (user) => {
    if (!user || !mentionMatch) return;
    const displayName = user.fullName || user.username || '';
    const before = draftContent.slice(0, mentionMatch.start);
    const after = draftContent.slice(mentionMatch.end);
    const inserted = `@${displayName} `;
    const nextVal = `${before}${inserted}${after}`;
    const nextCursor = before.length + inserted.length;

    setDraftContent(nextVal);
    setDraftMentionedUserIds((prev) => (prev.includes(user.id) ? prev : [...prev, user.id]));
    setMentionMatch(null);
    setMentionActiveIdx(0);

    requestAnimationFrame(() => {
      const ta = modalTextareaRef.current;
      if (ta) {
        ta.focus();
        ta.setSelectionRange(nextCursor, nextCursor);
      }
    });
  };

  const handleTriggerMentionButton = () => {
    const ta = modalTextareaRef.current;
    const cursorPos = ta ? (ta.selectionStart ?? draftContent.length) : draftContent.length;
    const before = draftContent.slice(0, cursorPos);
    const after = draftContent.slice(cursorPos);
    const needsSpace = before.length > 0 && !/\s$/.test(before);
    const prefix = needsSpace ? ' @' : '@';
    const nextVal = `${before}${prefix}${after}`;
    const nextCursor = before.length + prefix.length;

    setDraftContent(nextVal);
    setMentionMatch({ start: nextCursor - 1, end: nextCursor, query: '' });
    setMentionActiveIdx(0);

    requestAnimationFrame(() => {
      if (ta) {
        ta.focus();
        ta.setSelectionRange(nextCursor, nextCursor);
      }
    });
  };

  const renderHighlightedContent = (text) => {
    const segments = splitContentWithMentions(text, users);
    if (segments.length === 0) return text;
    return segments.map((seg, idx) => (
      seg.isMention ? (
        <span
          key={`m-${idx}`}
          className="inline-block px-1 py-0 rounded bg-blue-50 text-blue-700 font-semibold border border-blue-200/70"
        >
          {seg.text}
        </span>
      ) : (
        <React.Fragment key={`t-${idx}`}>{seg.text}</React.Fragment>
      )
    ));
  };

  // Convert to DailyTask Modal (when user clicks '+ Tạo công việc')
  const [convertingTicket, setConvertingTicket] = useState(null);
  const [viewingLinkedTasksTicket, setViewingLinkedTasksTicket] = useState(null);
  const [taskForm, setTaskForm] = useState({
    title: '',
    description: '',
    assigneeIds: [],
    priority: DAILY_TASK_PRIORITIES.MEDIUM,
    createdDate: nowDatetimeLocalVn(),
    dueDate: endOfDayDatetimeLocalVn(),
    handoverDocs: [],
    extraAttachments: []
  });
  const [creatingTask, setCreatingTask] = useState(false);
  const [taskError, setTaskError] = useState('');
  const taskExtraFileRef = useRef(null);

  const combinedSearch = `${searchQuery || ''} ${localSearch || ''}`.trim();

  const filteredTickets = useMemo(
    () => filterDailyTickets(tickets, { statusFilter, query: combinedSearch }),
    [tickets, statusFilter, combinedSearch]
  );

  const openCount = useMemo(
    () => (Array.isArray(tickets) ? tickets.filter((t) => (t?.linkedTasks || []).length === 0).length : 0),
    [tickets]
  );
  const convertedCount = useMemo(
    () => (Array.isArray(tickets) ? tickets.filter((t) => (t?.linkedTasks || []).length > 0).length : 0),
    [tickets]
  );

  const pagination = usePagination(filteredTickets, {
    defaultPageSize: TICKET_ZOOM_LEVELS[DEFAULT_ZOOM_INDEX].pageSize,
    resetKey: `${statusFilter}|${combinedSearch}`
  });

  const applyZoomIndex = useCallback((nextIdx) => {
    const clamped = Math.max(0, Math.min(TICKET_ZOOM_LEVELS.length - 1, nextIdx));
    setZoomIndex(clamped);
    const nextCfg = TICKET_ZOOM_LEVELS[clamped];
    if (nextCfg) {
      pagination.setPageSize(nextCfg.pageSize);
    }
  }, [pagination.setPageSize]);

  // Ctrl + Mouse Wheel zoom inside the ticket board
  useEffect(() => {
    const el = boardContainerRef.current;
    if (!el) return undefined;
    const onWheel = (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      if (e.deltaY < 0) {
        applyZoomIndex(zoomIndex + 1);
      } else if (e.deltaY > 0) {
        applyZoomIndex(zoomIndex - 1);
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomIndex, applyZoomIndex]);

  const uploadRawFiles = useCallback(
    async (rawFiles) => {
      const files = Array.from(rawFiles || []).filter(Boolean);
      if (files.length === 0) return [];
      const results = [];
      for (const file of files) {
        const payload = await prepareUploadedFilePayload(file, {
          uploadedBy: currentUser?.id || ''
        });
        results.push(payload);
      }
      return results;
    },
    [currentUser?.id]
  );

  const openModalWithDroppedFiles = useCallback(
    async (rawFiles) => {
      const files = Array.from(rawFiles || []).filter(Boolean);
      if (files.length === 0) return;
      setErrorMsg('');
      if (!showTicketModal) {
        setEditingTicket(null);
        setDraftContent('');
        setDraftAttachments([]);
        setShowTicketModal(true);
      }
      setUploadingDraftFiles(true);
      try {
        const uploaded = await uploadRawFiles(files);
        if (uploaded.length > 0) {
          setDraftAttachments((prev) => [...prev, ...uploaded]);
        }
      } catch (err) {
        setErrorMsg(err?.message || 'Không thể tải tệp đính kèm.');
      } finally {
        setUploadingDraftFiles(false);
      }
    },
    [showTicketModal, uploadRawFiles]
  );

  // Full-page Drag & Drop / Ctrl+V listener -> opens Create Ticket popup with files attached
  useEffect(() => {
    const onDragEnter = (e) => {
      if (convertingTicket) return;
      if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) {
        e.preventDefault();
        dragDepthRef.current += 1;
        setIsDraggingOver(true);
      }
    };
    const onDragLeave = (e) => {
      if (convertingTicket) return;
      e.preventDefault();
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) {
        setIsDraggingOver(false);
      }
    };
    const onDragOver = (e) => {
      if (convertingTicket) return;
      if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) {
        e.preventDefault();
      }
    };
    const onDrop = async (e) => {
      if (convertingTicket) return;
      const dropped = Array.from(e.dataTransfer?.files || []);
      if (dropped.length === 0) return;
      e.preventDefault();
      dragDepthRef.current = 0;
      setIsDraggingOver(false);
      await openModalWithDroppedFiles(dropped);
    };

    const onPaste = async (e) => {
      if (convertingTicket) return;
      const items = Array.from(e.clipboardData?.items || []);
      const fileItems = items
        .filter((it) => it && it.kind === 'file')
        .map((it) => it.getAsFile())
        .filter(Boolean);
      if (fileItems.length === 0) return;

      if (!showTicketModal) {
        const tag = String(document.activeElement?.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea') return;
      }
      e.preventDefault();
      await openModalWithDroppedFiles(fileItems);
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('drop', onDrop);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('drop', onDrop);
      window.removeEventListener('paste', onPaste);
    };
  }, [convertingTicket, showTicketModal, openModalWithDroppedFiles]);

  const handleOpenCreateModal = () => {
    setErrorMsg('');
    setEditingTicket(null);
    setDraftContent('');
    setDraftAttachments([]);
    setDraftMentionedUserIds([]);
    setMentionMatch(null);
    setShowTicketModal(true);
  };

  const handleOpenEditModal = (ticket) => {
    setErrorMsg('');
    setEditingTicket(ticket);
    setDraftContent(ticket.content || '');
    setDraftAttachments(Array.isArray(ticket.attachments) ? [...ticket.attachments] : []);
    setDraftMentionedUserIds(Array.isArray(ticket.mentionedUserIds) ? [...ticket.mentionedUserIds] : []);
    setMentionMatch(null);
    setShowTicketModal(true);
  };

  const handleModalFileSelect = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    setUploadingDraftFiles(true);
    try {
      const uploaded = await uploadRawFiles(files);
      setDraftAttachments((prev) => [...prev, ...uploaded]);
    } catch (err) {
      setErrorMsg(err?.message || 'Không thể tải tệp đính kèm.');
    } finally {
      setUploadingDraftFiles(false);
    }
  };

  const handleSubmitTicketModal = async (e) => {
    e?.preventDefault?.();
    setErrorMsg('');
    const trimmed = draftContent.trim();
    if (!trimmed && draftAttachments.length === 0) {
      setErrorMsg('Vui lòng nhập nội dung ghi chú hoặc đính kèm ít nhất 1 ảnh/tệp.');
      return;
    }
    // Derive mentionedUserIds from both explicit picks & @FullName still present in text
    const resolvedMentionIds = Array.from(new Set([
      ...draftMentionedUserIds.filter((uid) => {
        const u = userMap.get(uid);
        return !u?.fullName || trimmed.toLowerCase().includes(`@${u.fullName.toLowerCase()}`);
      }),
      ...activeUsers
        .filter((u) => u?.fullName && trimmed.toLowerCase().includes(`@${u.fullName.toLowerCase()}`))
        .map((u) => u.id)
    ]));

    setSavingTicket(true);
    try {
      if (editingTicket) {
        await onUpdateTicket?.(editingTicket.id, {
          content: trimmed,
          attachments: draftAttachments,
          mentionedUserIds: resolvedMentionIds
        });
      } else {
        await onCreateTicket?.({
          content: trimmed,
          attachments: draftAttachments,
          mentionedUserIds: resolvedMentionIds
        });
      }
      setShowTicketModal(false);
      setEditingTicket(null);
      setDraftContent('');
      setDraftAttachments([]);
      setDraftMentionedUserIds([]);
      setMentionMatch(null);
    } catch (err) {
      setErrorMsg(err?.message || (editingTicket ? 'Không thể cập nhật Ticket.' : 'Không thể tạo Ticket.'));
    } finally {
      setSavingTicket(false);
    }
  };

  const handleOpenConvertModal = (ticket) => {
    setTaskError('');
    setConvertingTicket(ticket);
    setTaskForm({
      title: '', // Intentionally EMPTY per user requirement
      description: '',
      assigneeIds: currentUser?.id ? [currentUser.id] : [],
      priority: DAILY_TASK_PRIORITIES.MEDIUM,
      createdDate: nowDatetimeLocalVn(),
      dueDate: endOfDayDatetimeLocalVn(),
      handoverDocs: [],
      extraAttachments: []
    });
  };

  const handleToggleTaskAssignee = (userId) => {
    setTaskForm((prev) => {
      const exists = prev.assigneeIds.includes(userId);
      return {
        ...prev,
        assigneeIds: exists
          ? prev.assigneeIds.filter((id) => id !== userId)
          : [...prev.assigneeIds, userId]
      };
    });
  };

  const handleTaskExtraFiles = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    try {
      const uploaded = await uploadRawFiles(files);
      setTaskForm((prev) => ({
        ...prev,
        extraAttachments: [...prev.extraAttachments, ...uploaded]
      }));
    } catch (err) {
      setTaskError(err?.message || 'Không thể đính kèm thêm tệp.');
    }
  };

  const handleSubmitConvertTask = async (e) => {
    e.preventDefault();
    if (!convertingTicket) return;
    setTaskError('');
    const title = taskForm.title.trim();
    if (!title) {
      setTaskError('Vui lòng nhập tên công việc.');
      return;
    }

    const ticketAtts = Array.isArray(convertingTicket.attachments) ? convertingTicket.attachments : [];
    const mergedAttachments = [...ticketAtts, ...(taskForm.extraAttachments || [])];
    const primaryAssigneeId = taskForm.assigneeIds[0] || null;
    const secondaryAssigneeId = taskForm.assigneeIds[1] || null;

    setCreatingTask(true);
    try {
      await onCreateTaskFromTicket?.(convertingTicket.id, {
        title,
        description: taskForm.description.trim(),
        assigneeId: primaryAssigneeId,
        secondaryAssigneeId,
        assigneeIds: taskForm.assigneeIds,
        priority: taskForm.priority,
        createdDate: fromDatetimeLocalToIsoVn(taskForm.createdDate),
        dueDate: fromDatetimeLocalToIsoVn(taskForm.dueDate),
        attachments: mergedAttachments,
        handoverDocs: taskForm.handoverDocs
      });
      setConvertingTicket(null);
    } catch (err) {
      setTaskError(err?.message || 'Không thể tạo công việc từ Ticket.');
    } finally {
      setCreatingTask(false);
    }
  };

  const handleDeleteTicket = async (ticket) => {
    const ok = await confirm({
      title: 'Xác nhận xóa Ticket',
      message: `Bạn có chắc chắn muốn xóa Ticket "${ticket.code}"?`
    });
    if (!ok) return;
    await onDeleteTicket?.(ticket.id);
  };

  return (
    <div className="space-y-4">
      {/* Full-screen Drag & Drop Overlay */}
      {isDraggingOver && (
        <div className="fixed inset-0 z-50 bg-blue-600/15 backdrop-blur-[2px] border-4 border-dashed border-blue-500 flex items-center justify-center pointer-events-none">
          <div className="rounded-2xl bg-white border border-blue-300 px-6 py-5 shadow-2xl text-center space-y-1.5">
            <Upload className="w-8 h-8 text-blue-600 mx-auto" />
            <div className="text-base font-bold text-blue-700">
              Thả ảnh / tài liệu vào đây để tạo Ticket
            </div>
            <div className="text-xs text-slate-500">
              Hỗ trợ Ảnh chụp màn hình, Word (.docx), PDF, Excel (.xlsx)
            </div>
          </div>
        </div>
      )}

      {/* Sticky Compact Control Bar: Filters on LEFT, '+ Tạo Ticket' on RIGHT (no redundant title/caption) */}
      <div className="sticky top-0 z-20 bg-white/95 backdrop-blur-xs border border-slate-200 rounded-xl px-3.5 py-2.5 shadow-2xs space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Left: Filter tabs + Search */}
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5">
              {[
                { id: DAILY_TICKET_FILTERS.ALL, label: `Tất cả (${tickets.length})` },
                { id: DAILY_TICKET_FILTERS.OPEN, label: `Chưa nhận (${openCount})` },
                { id: DAILY_TICKET_FILTERS.CONVERTED, label: `Đã tạo việc (${convertedCount})` }
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${
                    statusFilter === tab.id
                      ? 'bg-white text-blue-700 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={localSearch}
                onChange={(e) => setLocalSearch(e.target.value)}
                placeholder="Tìm mã TK-, nội dung, tệp..."
                className="w-52 sm:w-64 pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          {/* Right: Refresh + '+ Tạo Ticket' */}
          <div className="flex items-center gap-2 shrink-0">
            {onRefreshTickets && (
              <button
                type="button"
                onClick={onRefreshTickets}
                aria-label="Làm mới danh sách Ticket"
                className="p-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
            )}
            <button
              type="button"
              onClick={handleOpenCreateModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-2xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Tạo Ticket
            </button>
          </div>
        </div>

        {errorMsg && !showTicketModal && (
          <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700 font-medium flex items-center justify-between gap-2">
            <span>{errorMsg}</span>
            <button type="button" onClick={() => setErrorMsg('')} className="text-rose-500 hover:text-rose-700 cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Masonry Ticket Board: auto-fit height for text/file cards, full preview for image cards, zoomable */}
      <div
        ref={boardContainerRef}
        className="min-h-[380px] rounded-2xl border border-dashed border-slate-200 bg-slate-50/40 p-3.5"
      >
        {pagination.pageItems.length === 0 ? (
          <div className="py-20 text-center text-xs font-medium text-slate-400">
            Chưa có Ticket nào. Kéo thả ảnh / tài liệu vào màn hình hoặc bấm &ldquo;+ Tạo Ticket&rdquo; ở góc trên.
          </div>
        ) : (
          <div data-testid="ticket-masonry-board" className={`${zoomConfig.colsCls} gap-3.5`}>
            {pagination.pageItems.map((ticket) => {
              const linkedTasks = Array.isArray(ticket.linkedTasks) ? ticket.linkedTasks : [];
              const hasTasks = linkedTasks.length > 0;
              const attachments = Array.isArray(ticket.attachments) ? ticket.attachments : [];
              const imgAttachments = attachments.filter(isImageAttachment);
              const otherAttachments = attachments.filter((att) => !isImageAttachment(att));
              const canManage = canManageDailyTicket(ticket, currentUser, isLeader);

              return (
                <div
                  key={ticket.id}
                  data-testid={`ticket-card-${ticket.id}`}
                  className={`break-inside-avoid mb-3.5 w-full rounded-2xl bg-white border border-slate-200 ${zoomConfig.cardPad} flex flex-col gap-2.5 transition-all shadow-2xs ${
                    hasTasks ? 'opacity-55 hover:opacity-100 bg-slate-50/90' : 'hover:border-slate-300 hover:shadow-xs'
                  }`}
                >
                  <div className="space-y-2">
                    {/* Card Header: Row 1 = Code (left) + Edit/Delete icons (right) — never overlaps */}
                    <div className="flex items-center justify-between gap-1.5 text-xs">
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-800 font-mono text-[10px] font-bold truncate">
                        {ticket.code}
                      </span>

                      {canManage && (
                        <div className="flex items-center gap-0.5 shrink-0">
                          {onUpdateTicket && (
                            <button
                              type="button"
                              onClick={() => handleOpenEditModal(ticket)}
                              aria-label={`Chỉnh sửa Ticket ${ticket.code}`}
                              title="Chỉnh sửa Ticket"
                              className="p-1 rounded-md text-slate-400 hover:text-blue-600 hover:bg-blue-50 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {onDeleteTicket && (
                            <button
                              type="button"
                              onClick={() => handleDeleteTicket(ticket)}
                              aria-label={`Xóa Ticket ${ticket.code}`}
                              title="Xóa Ticket"
                              className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Row 2: Author with Avatar + Status badge + timestamp */}
                    <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                        <UserAvatar name={ticket.createdByName || 'Thành viên'} size="sm" />
                        <strong className="text-slate-800 truncate">{ticket.createdByName || 'Thành viên'}</strong>
                        <span className="shrink-0">· {formatVnDateTime(ticket.createdAt) || ticket.createdAt || '—'}</span>
                      </span>
                      {hasTasks ? (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-semibold shrink-0">
                          <CheckCircle2 className="w-2.5 h-2.5" />
                          {linkedTasks.length} việc
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-semibold shrink-0">
                          ● Mới
                        </span>
                      )}
                    </div>

                    {/* Image thumbnails (keeps full visual preview height) */}
                    {imgAttachments.length > 0 && (
                      <div className={`grid ${imgAttachments.length > 1 ? 'grid-cols-2' : 'grid-cols-1'} gap-1.5`}>
                        {imgAttachments.map((img, idx) => {
                          const src = resolveAttachmentPreviewSrc(img);
                          return (
                            <button
                              key={img.id || `${img.fileName}-${idx}`}
                              type="button"
                              onClick={() => previewFile(img)}
                              className="rounded-lg overflow-hidden border border-slate-200 bg-slate-50 hover:border-blue-400 cursor-pointer text-left"
                            >
                              {src ? (
                                <img
                                  src={src}
                                  alt={img.fileName || 'Ảnh đính kèm'}
                                  className={`w-full ${zoomConfig.imgH} object-cover`}
                                />
                              ) : (
                                <div className="h-20 px-2 flex flex-col items-center justify-center gap-1 text-slate-500">
                                  <ImageIcon className="w-5 h-5 text-blue-500" />
                                  <span className="text-[10px] truncate max-w-full">{img.fileName || 'Ảnh đính kèm'}</span>
                                </div>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Note text (auto-fit height, highlighted @mentions) */}
                    {ticket.content && (
                      <div className={`${zoomConfig.compact ? 'text-[11px]' : 'text-xs'} text-slate-800 whitespace-pre-wrap leading-relaxed break-words`}>
                        {renderHighlightedContent(ticket.content)}
                      </div>
                    )}

                    {/* Word / PDF / Excel attachment chips */}
                    {otherAttachments.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {otherAttachments.map((att, idx) => (
                          <button
                            key={att.id || `${att.fileName}-${idx}`}
                            type="button"
                            onClick={() => previewFile(att)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 text-[11px] text-slate-700 max-w-full cursor-pointer"
                          >
                            {renderFileTypeIcon(att.fileName)}
                            <span className="truncate max-w-[150px]">{att.fileName || 'Tệp đính kèm'}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Footer: Full creators summary + Eye button + single-line action button */}
                  <div className="pt-2 border-t border-slate-100 space-y-1.5">
                    {hasTasks && (() => {
                      const firstLt = linkedTasks[0];
                      const ft = firstLt?.taskId ? dailyTaskMap.get(firstLt.taskId) : null;
                      const firstUid = (Array.isArray(ft?.assigneeIds) && ft.assigneeIds[0]) || ft?.assigneeId;
                      const firstPersonName = (firstUid && userMap.get(firstUid)?.fullName) || firstLt?.createdByName || 'Nhân sự';
                      const summaryText = formatLinkedCreatorsSummary(linkedTasks, dailyTaskMap, userMap);
                      return (
                        <div className="flex items-center justify-between gap-1.5 text-[11px] text-slate-700">
                          <div className="flex flex-wrap items-center gap-1 min-w-0 leading-snug">
                            {!zoomConfig.compact && (
                              <span className="text-slate-500 shrink-0">Đã tạo bởi:</span>
                            )}
                            <span className="inline-flex items-center gap-1 min-w-0">
                              <UserAvatar name={firstPersonName} size="xs" />
                              <strong className="text-emerald-700 truncate">{summaryText}</strong>
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setViewingLinkedTasksTicket(ticket)}
                            aria-label={`Xem công việc đã tạo từ ${ticket.code}`}
                            title="Xem chi tiết công việc đã tạo từ Ticket này"
                            className="p-1 rounded-md text-slate-500 hover:text-blue-700 hover:bg-blue-50 shrink-0 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })()}

                    <button
                      type="button"
                      onClick={() => handleOpenConvertModal(ticket)}
                      className={`w-full inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg whitespace-nowrap ${zoomConfig.compact ? 'text-[11px]' : 'text-xs'} font-semibold cursor-pointer transition ${
                        hasTasks
                          ? 'bg-amber-400 hover:bg-amber-500 text-amber-950 border border-amber-500/60'
                          : 'bg-blue-600 hover:bg-blue-700 text-white'
                      }`}
                    >
                      <Plus className="w-3.5 h-3.5 shrink-0" />
                      {hasTasks
                        ? (zoomConfig.compact ? 'Tạo tiếp' : 'Tạo tiếp công việc')
                        : 'Tạo công việc'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {filteredTickets.length > 0 && (
        <PaginationBar
          currentPage={pagination.currentPage}
          pageSize={pagination.pageSize}
          totalItems={pagination.totalItems}
          totalPages={pagination.totalPages}
          startItem={pagination.startItem}
          endItem={pagination.endItem}
          pageSizeOptions={TICKET_PAGE_SIZE_OPTIONS}
          itemLabel="ticket"
          onPageChange={pagination.setPage}
          onPageSizeChange={pagination.setPageSize}
        />
      )}

      {/* Floating Zoom Controls (bottom-right) */}
      <div
        className="fixed bottom-5 right-5 z-30 inline-flex items-center gap-1 rounded-xl bg-white/95 backdrop-blur-xs border border-slate-200 shadow-lg px-1.5 py-1 text-xs"
        title="Giữ Ctrl + Lăn chuột hoặc bấm − / + để thu phóng lưới Ticket"
      >
        <button
          type="button"
          onClick={() => applyZoomIndex(zoomIndex - 1)}
          disabled={zoomIndex <= 0}
          aria-label="Thu nhỏ lưới Ticket"
          className="p-1.5 rounded-lg text-slate-700 hover:bg-slate-100 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => applyZoomIndex(DEFAULT_ZOOM_INDEX)}
          aria-label="Đặt lại mức thu phóng 100%"
          className="px-2 py-1 rounded-lg font-mono text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer tabular-nums"
        >
          {zoomConfig.pct}%
        </button>
        <button
          type="button"
          onClick={() => applyZoomIndex(zoomIndex + 1)}
          disabled={zoomIndex >= TICKET_ZOOM_LEVELS.length - 1}
          aria-label="Phóng to lưới Ticket"
          className="p-1.5 rounded-lg text-slate-700 hover:bg-slate-100 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Modal 1: Create or Edit Ticket (also auto-opens after Drag & Drop / Ctrl+V) */}
      {showTicketModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => !savingTicket && setShowTicketModal(false)}
        >
          <form
            onSubmit={handleSubmitTicketModal}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  {editingTicket ? `Chỉnh sửa Ticket ${editingTicket.code}` : 'Tạo Ticket mới'}
                </h2>
                <p className="text-xs text-slate-500">
                  Điền tiêu đề / ghi chú nếu cần (không bắt buộc nếu đã có ảnh hoặc tệp đính kèm).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowTicketModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              {errorMsg && (
                <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700 font-medium">
                  {errorMsg}
                </div>
              )}

              <div className="relative">
                <textarea
                  ref={modalTextareaRef}
                  rows={4}
                  autoFocus
                  value={draftContent}
                  onChange={handleDraftContentChange}
                  onKeyDown={(e) => {
                    if (mentionMatch && mentionCandidates.length > 0) {
                      if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        setMentionActiveIdx((prev) => (prev + 1) % mentionCandidates.length);
                        return;
                      }
                      if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        setMentionActiveIdx((prev) => (prev - 1 + mentionCandidates.length) % mentionCandidates.length);
                        return;
                      }
                      if (e.key === 'Enter' || e.key === 'Tab') {
                        e.preventDefault();
                        handleSelectMentionUser(mentionCandidates[mentionActiveIdx] || mentionCandidates[0]);
                        return;
                      }
                      if (e.key === 'Escape') {
                        e.preventDefault();
                        setMentionMatch(null);
                        return;
                      }
                    }
                    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                      handleSubmitTicketModal(e);
                    }
                  }}
                  placeholder="Dán đoạn chat Zalo / điền ghi chú nhanh... Gõ @ để nhắc tên nhân sự"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 resize-y"
                />

                {mentionMatch && (
                  <div
                    role="listbox"
                    aria-label="Gợi ý nhân sự được nhắc đến"
                    className="mt-1 rounded-xl border border-slate-200 bg-white shadow-lg max-h-44 overflow-y-auto py-1 z-20"
                  >
                    {mentionCandidates.length === 0 ? (
                      <div className="px-3 py-2 text-xs text-slate-400">Không tìm thấy nhân sự phù hợp</div>
                    ) : (
                      mentionCandidates.map((u, idx) => (
                        <button
                          key={u.id}
                          type="button"
                          role="option"
                          aria-selected={idx === mentionActiveIdx}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            handleSelectMentionUser(u);
                          }}
                          className={`w-full px-3 py-1.5 flex items-center gap-2 text-left text-xs cursor-pointer transition ${
                            idx === mentionActiveIdx
                              ? 'bg-blue-50 text-blue-800 font-semibold'
                              : 'text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <UserAvatar name={u.fullName} size="sm" />
                          <span className="truncate">{u.fullName}</span>
                          {u.username && (
                            <span className="text-[10px] text-slate-400 ml-auto shrink-0">@{u.username}</span>
                          )}
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>

              {uploadingDraftFiles && (
                <div className="inline-flex items-center gap-1.5 text-xs text-blue-700 font-medium">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  Đang tải ảnh / tệp lên...
                </div>
              )}

              {draftAttachments.length > 0 && (
                <div className="space-y-2">
                  {/* Image thumbnails inside modal */}
                  {draftAttachments.some(isImageAttachment) && (
                    <div className="grid grid-cols-3 gap-2">
                      {draftAttachments.map((att, idx) => {
                        if (!isImageAttachment(att)) return null;
                        const src = resolveAttachmentPreviewSrc(att);
                        return (
                          <div key={`img-${att.fileName}-${idx}`} className="relative rounded-lg overflow-hidden border border-slate-200 bg-slate-50">
                            {src ? (
                              <img src={src} alt={att.fileName} className="w-full h-20 object-cover" />
                            ) : (
                              <div className="h-20 flex items-center justify-center text-[10px] text-slate-500 px-1 truncate">
                                {att.fileName}
                              </div>
                            )}
                            <button
                              type="button"
                              onClick={() => setDraftAttachments((prev) => prev.filter((_, i) => i !== idx))}
                              aria-label={`Gỡ ${att.fileName}`}
                              className="absolute top-1 right-1 p-0.5 rounded-full bg-slate-900/70 text-white hover:bg-rose-600 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Non-image file chips inside modal */}
                  {draftAttachments.some((a) => !isImageAttachment(a)) && (
                    <div className="flex flex-wrap gap-1.5">
                      {draftAttachments.map((att, idx) => {
                        if (isImageAttachment(att)) return null;
                        return (
                          <span
                            key={`file-${att.fileName}-${idx}`}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700"
                          >
                            {renderFileTypeIcon(att.fileName)}
                            <span className="max-w-[180px] truncate">{att.fileName}</span>
                            <button
                              type="button"
                              onClick={() => setDraftAttachments((prev) => prev.filter((_, i) => i !== idx))}
                              className="text-slate-400 hover:text-rose-600 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-1.5">
                  <input
                    ref={modalFileInputRef}
                    type="file"
                    multiple
                    className="hidden"
                    onChange={handleModalFileSelect}
                  />
                  <button
                    type="button"
                    onClick={() => modalFileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer"
                  >
                    <Paperclip className="w-3.5 h-3.5" />
                    Chọn ảnh / Word / PDF / Excel
                  </button>
                  <button
                    type="button"
                    onClick={handleTriggerMentionButton}
                    title="Nhắc tên nhân sự (@)"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-300 hover:text-blue-700 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    @ Nhắc tên
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowTicketModal(false)}
                    disabled={savingTicket}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={savingTicket || uploadingDraftFiles}
                    className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {savingTicket
                      ? 'Đang lưu...'
                      : (editingTicket ? 'Lưu thay đổi' : 'Tạo Ticket')}
                  </button>
                </div>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Modal 2: Create Daily Task from Ticket (Title EMPTY + Evidence from Ticket) */}
      {convertingTicket && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => !creatingTask && setConvertingTicket(null)}
        >
          <form
            onSubmit={handleSubmitConvertTask}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between shrink-0">
              <div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900">Tạo công việc hàng ngày</h2>
                <p className="text-xs text-slate-500">
                  Dẫn chứng tự động gắn từ Ticket <strong className="text-slate-800">{convertingTicket.code}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConvertingTicket(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto">
              {/* Ticket Evidence Box */}
              <div className="rounded-xl bg-blue-50/50 border border-blue-200 p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-blue-800">
                    Dẫn chứng gốc từ Ticket {convertingTicket.code}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {convertingTicket.createdByName || 'Thành viên'} · {formatVnDateTime(convertingTicket.createdAt) || convertingTicket.createdAt}
                  </span>
                </div>
                {convertingTicket.content && (
                  <p className="text-xs text-slate-800 whitespace-pre-wrap leading-relaxed">
                    {convertingTicket.content}
                  </p>
                )}
                {Array.isArray(convertingTicket.attachments) && convertingTicket.attachments.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {convertingTicket.attachments.map((att, idx) => (
                      <button
                        key={att.id || `${att.fileName}-${idx}`}
                        type="button"
                        onClick={() => previewFile(att)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-blue-200 text-[11px] text-slate-700 hover:border-blue-400 cursor-pointer"
                      >
                        {renderFileTypeIcon(att.fileName)}
                        <span className="max-w-[180px] truncate">{att.fileName}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {taskError && (
                <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700 font-medium">
                  {taskError}
                </div>
              )}

              {/* Title (EMPTY by default) */}
              <div>
                <label htmlFor="ticket-task-title" className="block text-xs font-semibold text-slate-700 mb-1">
                  Tên công việc *
                </label>
                <input
                  id="ticket-task-title"
                  type="text"
                  autoFocus
                  value={taskForm.title}
                  onChange={(e) => setTaskForm((prev) => ({ ...prev, title: e.target.value }))}
                  placeholder="Nhập tên công việc cụ thể..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                />
              </div>

              {/* Priority & Dates */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="ticket-task-priority" className="block text-xs font-semibold text-slate-700 mb-1">
                    Độ ưu tiên
                  </label>
                  <select
                    id="ticket-task-priority"
                    value={taskForm.priority}
                    onChange={(e) => setTaskForm((prev) => ({ ...prev, priority: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs text-slate-800 bg-white"
                  >
                    {Object.values(DAILY_TASK_PRIORITIES).map((p) => (
                      <option key={p} value={p}>{DAILY_TASK_PRIORITY_LABELS[p] || p}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Thời gian bắt đầu</label>
                  <DateTimeInput
                    value={taskForm.createdDate}
                    onChange={(val) => setTaskForm((prev) => ({ ...prev, createdDate: val }))}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Hạn hoàn thành</label>
                  <DateTimeInput
                    value={taskForm.dueDate}
                    onChange={(val) => setTaskForm((prev) => ({ ...prev, dueDate: val }))}
                  />
                </div>
              </div>

              {/* Assignees — using the exact same TaskAssigneeTabs UI as DailyTasksPage */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Người thực hiện (có thể chọn nhiều người)
                </label>
                <TaskAssigneeTabs
                  users={activeUsers}
                  assigneeIds={taskForm.assigneeIds}
                  onChangeAssigneeIds={(ids) => setTaskForm((prev) => ({ ...prev, assigneeIds: ids }))}
                />
              </div>

              {/* Description */}
              <div>
                <label htmlFor="ticket-task-desc" className="block text-xs font-semibold text-slate-700 mb-1">
                  Mô tả / Ghi chú hướng xử lý (tùy chọn)
                </label>
                <textarea
                  id="ticket-task-desc"
                  rows={2}
                  value={taskForm.description}
                  onChange={(e) => setTaskForm((prev) => ({ ...prev, description: e.target.value }))}
                  placeholder="Nhập thêm chi tiết thực hiện nếu cần..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-blue-500 resize-y"
                />
              </div>

              {/* Handover Docs */}
              <DailyHandoverDocsSection
                docs={taskForm.handoverDocs}
                onChange={(nextDocs) => setTaskForm((prev) => ({ ...prev, handoverDocs: nextDocs }))}
              />

              {/* Extra Attachments */}
              <div className="space-y-1.5">
                <input
                  ref={taskExtraFileRef}
                  type="file"
                  multiple
                  className="hidden"
                  onChange={handleTaskExtraFiles}
                />
                <button
                  type="button"
                  onClick={() => taskExtraFileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer"
                >
                  <Paperclip className="w-3.5 h-3.5" />
                  Đính kèm thêm tệp vào công việc
                </button>
                {taskForm.extraAttachments.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {taskForm.extraAttachments.map((att, idx) => (
                      <span
                        key={`${att.fileName}-${idx}`}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-50 border border-slate-200 text-[11px] text-slate-700"
                      >
                        {att.fileName}
                        <button
                          type="button"
                          onClick={() =>
                            setTaskForm((prev) => ({
                              ...prev,
                              extraAttachments: prev.extraAttachments.filter((_, i) => i !== idx)
                            }))
                          }
                          className="text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="px-5 py-3 border-t border-slate-100 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConvertingTicket(null)}
                disabled={creatingTask}
                className="px-3.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={creatingTask}
                className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {creatingTask ? 'Đang tạo...' : 'Lưu công việc'}
              </button>
            </div>
          </form>
        </div>
      )}
      {/* Modal 3: Detailed Inspector for Linked Tasks created from a Ticket (opened via Eye icon) */}
      {viewingLinkedTasksTicket && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => setViewingLinkedTasksTicket(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
          >
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900">
                  Chi tiết Công việc đã tạo từ Ticket {viewingLinkedTasksTicket.code}
                </h3>
                <p className="text-xs text-slate-500">
                  Tổng {(viewingLinkedTasksTicket.linkedTasks || []).length} công việc · Người tạo Ticket:{' '}
                  <strong className="text-slate-700">{viewingLinkedTasksTicket.createdByName || 'Thành viên'}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingLinkedTasksTicket(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 overflow-y-auto">
              {(viewingLinkedTasksTicket.linkedTasks || []).map((lt, idx) => {
                const fullTask = lt.taskId ? dailyTaskMap.get(lt.taskId) : null;
                const statusKey = fullTask?.status || 'in_progress';
                const statusLabel = DAILY_TASK_STATUS_LABELS[statusKey] || statusKey;
                const statusCls = TASK_STATUS_BADGE_CLS[statusKey] || TASK_STATUS_BADGE_CLS.backlog;
                const priorityKey = fullTask?.priority || DAILY_TASK_PRIORITIES.MEDIUM;
                const priorityLabel = DAILY_TASK_PRIORITY_LABELS[priorityKey] || 'Trung bình';
                const assigneeIds = Array.isArray(fullTask?.assigneeIds) && fullTask.assigneeIds.length > 0
                  ? fullTask.assigneeIds
                  : [fullTask?.assigneeId, fullTask?.secondaryAssigneeId].filter(Boolean);
                const assigneeNames = assigneeIds
                  .map((uid) => userMap.get(uid)?.fullName || uid)
                  .filter(Boolean);
                const taskAttachments = Array.isArray(fullTask?.attachments) ? fullTask.attachments : [];
                const handoverDocs = Array.isArray(fullTask?.handoverDocs) ? fullTask.handoverDocs : [];

                return (
                  <div
                    key={`${lt.taskId || idx}`}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-bold text-sm text-slate-900">
                        {fullTask?.title || lt.taskTitle || 'Công việc hàng ngày'}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${statusCls}`}>
                          {statusLabel}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${
                          priorityKey === DAILY_TASK_PRIORITIES.URGENT
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}>
                          {priorityLabel}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600">
                      <span>
                        Người tạo việc: <strong className="text-emerald-700">{lt.createdByName || 'Nhân sự'}</strong>
                      </span>
                      <span>
                        Người thực hiện:{' '}
                        <strong className="text-slate-900">
                          {assigneeNames.length > 0 ? assigneeNames.join(', ') : 'Chờ nhận việc'}
                        </strong>
                      </span>
                      {(fullTask?.createdDate || lt.createdAt) && (
                        <span>Bắt đầu: {formatVnDateTime(fullTask?.createdDate || lt.createdAt)}</span>
                      )}
                      {fullTask?.dueDate && (
                        <span className="font-semibold text-slate-800">
                          Hạn: {formatVnDateTime(fullTask.dueDate)}
                        </span>
                      )}
                    </div>

                    {fullTask?.description && (
                      <div className="rounded-lg bg-white border border-slate-200 px-3 py-2 text-xs text-slate-700 whitespace-pre-wrap">
                        {fullTask.description}
                      </div>
                    )}

                    {fullTask?.resultNote && (
                      <div className="rounded-lg bg-emerald-50/70 border border-emerald-200 px-3 py-1.5 text-[11px] text-emerald-900">
                        <strong>Kết quả:</strong> {fullTask.resultNote}
                      </div>
                    )}

                    {handoverDocs.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="font-semibold text-slate-600">Giấy tờ nhận lại:</span>
                        {handoverDocs.map((doc, dIdx) => (
                          <span
                            key={doc.id || dIdx}
                            className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700"
                          >
                            {doc.name || 'Giấy tờ'} ({doc.received ? 'Đã nhận' : 'Chưa nhận'})
                          </span>
                        ))}
                      </div>
                    )}

                    {taskAttachments.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className="text-[11px] font-semibold text-slate-600">Tệp đính kèm:</span>
                        {taskAttachments.map((att, aIdx) => (
                          <button
                            key={att.id || `${att.fileName}-${aIdx}`}
                            type="button"
                            onClick={() => previewFile(att)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white hover:bg-blue-50 border border-slate-200 hover:border-blue-300 text-[11px] text-slate-700 cursor-pointer"
                          >
                            {renderFileTypeIcon(att.fileName)}
                            <span className="max-w-[180px] truncate">{att.fileName || 'Tệp đính kèm'}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="px-5 py-3 border-t border-slate-100 flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setViewingLinkedTasksTicket(null)}
                className="px-4 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
