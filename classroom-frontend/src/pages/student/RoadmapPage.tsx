import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../stores/authStore';
import { HeaderNav } from '../../components/shared/HeaderNav';
import api from '../../services/api';
import '../../styles/student-theme.css';
import { StructuredFeedbackView } from '../../components/student/StructuredFeedbackView';
import { 
  Compass, Lock, Check, Sparkles, Award, AlertCircle, 
  AlertTriangle, User, LogOut, Search, Filter, CheckCircle2, Layers, BookOpen,
  History, Clock, Loader2, X, ChevronLeft, ThumbsUp, Copy
} from 'lucide-react';

export const RoadmapPage: React.FC = () => {
  const navigate = useNavigate();
  const { student, isAuthenticated, role, logout } = useAuthStore();

  const [roadmapTopics, setRoadmapTopics] = useState<any[]>([]);
  const [roadmapGoals, setRoadmapGoals] = useState<any[]>([]);
  const [selectedGoalId, setSelectedGoalId] = useState<string>('algo_foundation');
  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(null);
  const [hoveredTopicId, setHoveredTopicId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1.0);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const canvasRef = useRef<HTMLDivElement>(null);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;

  const [topics, setTopics] = useState<any[]>([]);
  const [problems, setProblems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [studentGroups, setStudentGroups] = useState<any[]>([]);
  const [selectedGroupMode, setSelectedGroupMode] = useState<'public' | 'private'>('public');
  const [selectedGroupId, setSelectedGroupId] = useState<string>('');

  const [modalSelectedSubtopic, setModalSelectedSubtopic] = useState<string>('ALL');
  const [modalSearchQuery, setModalSearchQuery] = useState<string>('');
  const [modalStatusFilter, setModalStatusFilter] = useState<'ALL' | 'UNSOLVED' | 'SOLVED'>('ALL');

  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [historyProblemId, setHistoryProblemId] = useState('');
  const [historyProblemTitle, setHistoryProblemTitle] = useState('');
  const [historySubmissions, setHistorySubmissions] = useState<any[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [selectedHistorySub, setSelectedHistorySub] = useState<any | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const parseAiFeedback = (aiFeedbackPart: string) => {
    if (!aiFeedbackPart) return null;

    let cleaned = aiFeedbackPart.trim();

    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();

    if ((cleaned.startsWith('"') && cleaned.endsWith('"')) || (cleaned.startsWith("'") && cleaned.endsWith("'"))) {
      try {
        cleaned = JSON.parse(cleaned);
      } catch (_) {
        cleaned = cleaned.slice(1, -1).trim();
      }
    }

    const match = cleaned.match(/\{[\s\S]*\}/);
    if (match) {
      let candidate = match[0].trim();
      
      try {
        const parsed = JSON.parse(candidate);
        if (parsed && typeof parsed === 'object') return parsed;
      } catch (_) {
        while (candidate.length > 2 && candidate.endsWith('}')) {
          candidate = candidate.slice(0, -1).trim();
          try {
            const parsed = JSON.parse(candidate);
            if (parsed && typeof parsed === 'object') return parsed;
          } catch (_) {}
        }
      }
    }

    try {
      const parsed = JSON.parse(cleaned);
      if (parsed && typeof parsed === 'object') return parsed;
    } catch (_) {}

    const cleanOverview = cleaned
      .replace(/[\{\}\"\']/g, '')
      .replace(/overview:|strengths:|improvements:/gi, '')
      .trim();

    return { overview: cleanOverview, strengths: [], improvements: [] };
  };

  const handleOpenHistory = async (probId: string, probTitle: string) => {
    setHistoryProblemId(probId);
    setHistoryProblemTitle(probTitle);
    setSelectedHistorySub(null);
    setHistoryLoading(true);
    setHistoryModalOpen(true);

    try {
      const res = await api.get(`/problems/${probId}/submissions`);
      const list = Array.isArray(res.data) ? res.data : (res.data?.submissions || []);
      setHistorySubmissions(list);
    } catch (err) {
      console.error('Failed to fetch submission history:', err);
      setHistorySubmissions([]);
    } finally {
      setHistoryLoading(false);
    }
  };

  useEffect(() => {
    setModalSelectedSubtopic('ALL');
    setModalSearchQuery('');
    setModalStatusFilter('ALL');
  }, [selectedTopicId]);

  useEffect(() => {
    if (!isAuthenticated || role !== 'STUDENT' || !student) {
      navigate('/');
      return;
    }
    fetchJoinedGroups();
  }, [isAuthenticated, role, student, navigate]);

  useEffect(() => {
    if (isAuthenticated && role === 'STUDENT' && student) {
      fetchRoadmapData(selectedGroupMode === 'private' && selectedGroupId ? selectedGroupId : undefined);
    }
  }, [selectedGroupMode, selectedGroupId, isAuthenticated, role, student]);

  const fetchJoinedGroups = async () => {
    try {
      const res = await api.get('/groups/student');
      const joined = res.data.groups || [];
      setStudentGroups(joined);
      if (joined.length > 0) {
        setSelectedGroupId(joined[0].id);
      }
    } catch (err) {
      console.error('Failed to load student joined groups for roadmap:', err);
    }
  };

  const fetchRoadmapData = async (groupId?: string) => {
    setLoading(true);
    try {
      const configRes = await api.get('/problems/roadmap/config');
      if (configRes.data && configRes.data.success) {
        setRoadmapTopics(configRes.data.topics || []);
        setRoadmapGoals(configRes.data.goals || []);
      }

      const params = groupId ? { groupId } : {};

      const recRes = await api.get('/problems/recommendations', { params });
      if (recRes.data) {
        setTopics(recRes.data.topics || []);
      }

      const probRes = await api.get('/problems', { params });
      if (probRes.data) {
        setProblems(probRes.data || []);
      }
    } catch (err) {
      console.error('Failed to fetch roadmap data:', err);
    } finally {
      setLoading(false);
    }
  };

  const getActiveLayout = () => {
    const goal = roadmapGoals.find((g: any) => g.id === selectedGoalId) || roadmapGoals[0];
    if (!goal || !roadmapTopics || roadmapTopics.length === 0) {
      return {
        coordinates: {} as Record<string, { x: number; y: number }>,
        dimensions: { width: 1100, height: 850 }
      };
    }

    const activeTopicIds = new Set((goal.requiredCompetencies || []).map((rc: any) => rc.topicId));
    
    const topicsByLevel: Record<number, string[]> = {};
    roadmapTopics.forEach((topic: any) => {
      if (activeTopicIds.has(topic.id)) {
        const lvl = topic.level;
        if (!topicsByLevel[lvl]) {
          topicsByLevel[lvl] = [];
        }
        topicsByLevel[lvl].push(topic.id);
      }
    });

    const coordinates: Record<string, { x: number; y: number }> = {};
    const startX = 120;
    const levelSpacingX = 260;
    const startY = 80;
    const levelSpacingY = 110;

    const MATH_TOPIC_IDS = ['algorithmic_number_theory', 'modular_matrix_math'];

    let maxNonMathNodes = 0;
    for (const list of Object.values(topicsByLevel)) {
      const nonMathCount = list.filter((id: string) => !MATH_TOPIC_IDS.includes(id)).length;
      if (nonMathCount > maxNonMathNodes) {
        maxNonMathNodes = nonMathCount;
      }
    }

    let hasActiveMath = false;
    for (const list of Object.values(topicsByLevel)) {
      if (list.some((id: string) => MATH_TOPIC_IDS.includes(id))) {
        hasActiveMath = true;
        break;
      }
    }

    const verticalMultiplier = maxNonMathNodes + (hasActiveMath ? 1.5 : 0);
    const totalGraphHeight = verticalMultiplier * levelSpacingY + startY * 2;
    const mathY = totalGraphHeight - startY - 20;
    
    const sortedLevels = Object.keys(topicsByLevel)
      .map(Number)
      .sort((a, b) => a - b);

    sortedLevels.forEach((lvl, xIndex) => {
      const allTopicsInLevel = topicsByLevel[lvl];
      const mathTopicsInLevel = allTopicsInLevel.filter((id: string) => MATH_TOPIC_IDS.includes(id));
      const nonMathTopicsInLevel = allTopicsInLevel.filter((id: string) => !MATH_TOPIC_IDS.includes(id));

      const nonMathCount = nonMathTopicsInLevel.length;
      const levelHeight = nonMathCount * levelSpacingY;
      const upperHeight = totalGraphHeight - (hasActiveMath ? levelSpacingY * 1.2 : 0);
      const topOffset = (upperHeight - levelHeight) / 2;

      nonMathTopicsInLevel.forEach((topicId, index) => {
        coordinates[topicId] = {
          x: startX + xIndex * levelSpacingX,
          y: topOffset + index * levelSpacingY + startY / 2,
        };
      });

      mathTopicsInLevel.forEach(topicId => {
        coordinates[topicId] = {
          x: startX + xIndex * levelSpacingX,
          y: mathY,
        };
      });
    });

    return {
      coordinates,
      dimensions: {
        width: startX + sortedLevels.length * levelSpacingX + 100,
        height: totalGraphHeight,
      }
    };
  };

  const { coordinates: activeCoordinates, dimensions: activeDimensions } = getActiveLayout();

  const handleZoomIn = () => setZoom(z => Math.min(2.5, z + 0.15));
  const handleZoomOut = () => setZoom(z => Math.max(0.4, z - 0.15));
  const handleZoomReset = () => {
    setZoom(1.0);
    setPan({ x: 0, y: 0 });
  };

  const focusOnNode = (topicId: string) => {
    const coord = activeCoordinates[topicId];
    if (!coord) return;

    const graphCenterX = activeDimensions.width / 2;
    const graphCenterY = activeDimensions.height / 2;
    const nodeOffsetX = coord.x - graphCenterX;
    const nodeOffsetY = coord.y - graphCenterY;

    const targetZoom = 1.15;
    setZoom(targetZoom);
    setPan({
      x: -nodeOffsetX * targetZoom,
      y: -nodeOffsetY * targetZoom,
    });

    setSelectedTopicId(topicId);
    setHoveredTopicId(topicId);
    setTimeout(() => {
      setHoveredTopicId(null);
    }, 1000);
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    setIsDragging(true);
    setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    setPan({
      x: e.clientX - dragStart.x,
      y: e.clientY - dragStart.y
    });
  };

  const handleMouseUp = () => setIsDragging(false);
  const handleMouseLeave = () => setIsDragging(false);

  const handleNativeWheel = useCallback((e: WheelEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const zoomFactor = 0.05;
    const currentZoom = zoomRef.current;
    const nextZoom = e.deltaY < 0 
      ? Math.min(2.5, currentZoom + zoomFactor)
      : Math.max(0.4, currentZoom - zoomFactor);
    setZoom(nextZoom);
  }, []);

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    el.addEventListener('wheel', handleNativeWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', handleNativeWheel);
    };
  }, [handleNativeWheel, loading]);

  const getConnectionPoints = (
    startNode: { x: number; y: number },
    endNode: { x: number; y: number },
    cardWidth = 140,
    cardHeight = 68
  ) => {
    const halfW = cardWidth / 2;
    const halfH = cardHeight / 2;
    const dx = endNode.x - startNode.x;
    const dy = endNode.y - startNode.y;

    let start = { x: startNode.x, y: startNode.y };
    let end = { x: endNode.x, y: endNode.y };
    let isHorizontal = Math.abs(dx) > Math.abs(dy);

    if (isHorizontal) {
      if (dx > 0) {
        start.x = startNode.x + halfW;
        end.x = endNode.x - halfW;
      } else {
        start.x = startNode.x - halfW;
        end.x = endNode.x + halfW;
      }
    } else {
      if (dy > 0) {
        start.y = startNode.y + halfH;
        end.y = endNode.y - halfH;
      } else {
        start.y = startNode.y - halfH;
        end.y = endNode.y + halfH;
      }
    }

    return { start, end, isHorizontal };
  };

  const getTopicIdsForProblem = (
    category: string | null | undefined,
    title: string | null | undefined,
    roadmapTopics: any[]
  ): string[] => {
    const matchedTopics = new Set<string>();
    const safeRoadmapTopics = roadmapTopics || [];

    if (category && typeof category === 'string') {
      const parts = category.split(/[;,|]+/).map(c => c.toLowerCase().trim()).filter(Boolean);
      for (const part of parts) {
        const normalizedPart = part.replace(/[-_]/g, ' ').replace(/\s+/g, ' ').trim();
        for (const topic of safeRoadmapTopics) {
          if (!topic) continue;
          const normalizedTopicId = topic.id.toLowerCase().replace(/[-_]/g, ' ').trim();
          if (part === topic.id || normalizedPart === normalizedTopicId) {
            matchedTopics.add(topic.id);
            continue;
          }
          const aliases = topic.aliases || [];
          if (aliases.some((alias: string) => {
            if (!alias) return false;
            const normalizedAlias = alias.toLowerCase().replace(/[-_]/g, ' ').replace(/\s+/g, ' ').trim();
            return normalizedPart === normalizedAlias;
          })) {
            matchedTopics.add(topic.id);
          }
        }
      }
    }

    if (matchedTopics.size === 0) {
      const titleLower = (title || '').toLowerCase();
      for (const topic of safeRoadmapTopics) {
        if (!topic) continue;
        const fallbackKeywords = topic.fallbackKeywords || [];
        if (fallbackKeywords.some((kw: string) => kw && titleLower.includes(kw.toLowerCase()))) {
          matchedTopics.add(topic.id);
        }
      }
    }

    if (matchedTopics.size === 0) {
      matchedTopics.add('programming_cpp');
    }

    return Array.from(matchedTopics);
  };

  const graphData = useMemo(() => {
    const nodes = roadmapTopics.map((t: any) => ({
      id: t.id,
      name: t.name,
      level: t.level
    }));

    const edges: { from: string; to: string; type: string }[] = [];
    roadmapTopics.forEach((t: any) => {
      if (t.prerequisites) {
        t.prerequisites.forEach((pre: any) => {
          edges.push({
            from: pre.topicId,
            to: t.id,
            type: 'prerequisite'
          });
        });
      }
    });

    return { nodes, edges };
  }, [roadmapTopics]);

  const handleStartPractice = (problemId: string) => {
    navigate(`/practice/${problemId}`);
  };

  const topicsAny = (topics || []) as any[];
  const masteredCount = topicsAny.filter(t => t.hasProblems && !t.evidence.includes('descendant_inference') && (t.mastery * t.confidence) >= 0.70).length;
  const inferredCount = topicsAny.filter(t => t.hasProblems && t.evidence.includes('descendant_inference') && (t.mastery * t.confidence) < 0.70).length;
  const learningCount = topicsAny.filter(t => t.hasProblems && t.unlocked && !t.evidence.includes('descendant_inference') && (t.mastery * t.confidence) < 0.70 && (t.mastery > 0.0 || t.evidence.includes('direct_practice'))).length;
  const readyCount = topicsAny.filter(t => t.hasProblems && t.unlocked && !t.evidence.includes('descendant_inference') && t.mastery === 0.0 && !t.evidence.includes('direct_practice')).length;
  const lockedCount = topicsAny.filter(t => t.hasProblems && !t.unlocked).length;

  const goal = roadmapGoals.find((g: any) => g.id === selectedGoalId) || roadmapGoals[0] || {
    id: 'algo_foundation',
    title: 'Nền tảng Thuật toán (Cấp độ 0 - 3)',
    description: '',
    requiredCompetencies: []
  };

  let totalGoalWeight = 0;
  let verifiedGoalWeight = 0;
  let verifiedCompetenciesCount = 0;

  (goal.requiredCompetencies || []).forEach((req: any) => {
    totalGoalWeight += req.weight;
    const rec = topicsAny.find(t => t.id === req.topicId);
    if (rec) {
      const hasDirectEvidence = rec.evidence.includes('direct_practice');
      const effMastery = rec.mastery * rec.confidence;
      const isVerified = hasDirectEvidence && effMastery >= 0.70;
      if (isVerified) {
        verifiedGoalWeight += req.weight;
        verifiedCompetenciesCount += 1;
      }
    }
  });

  const progressPercentage = totalGoalWeight > 0 ? Math.round((verifiedGoalWeight / totalGoalWeight) * 100) : 0;
  const totalCompetenciesCount = (goal.requiredCompetencies || []).length;
  const remainingCompetenciesCount = totalCompetenciesCount - verifiedCompetenciesCount;

  const frontierTopicIds = topicsAny
    .filter(rec => rec.unlocked && rec.hasProblems && (rec.mastery * rec.confidence) < 0.70)
    .sort((a, b) => b.recommendationPriority - a.recommendationPriority)
    .slice(0, 3)
    .map(t => t.id);

  return (
    <div className="student-theme h-screen bg-stone-50 text-stone-850 font-sans flex flex-col relative overflow-hidden">
      
      <div className="absolute top-0 left-1/4 w-[35rem] h-[35rem] bg-orange-500/5 rounded-full blur-[140px] pointer-events-none" />
      <div className="absolute bottom-0 right-1/4 w-[35rem] h-[35rem] bg-amber-500/5 rounded-full blur-[140px] pointer-events-none" />

      <HeaderNav activeTab="roadmap" />

      <main className="flex-1 w-full max-w-7xl mx-auto px-2 py-2 z-10 flex flex-col space-y-1 overflow-hidden min-h-0">
        
        <div className="bg-white border border-stone-200/80 px-4 py-2 rounded-2xl shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-2 text-left select-none flex-shrink-0">
          <div className="space-y-2 flex-1">
            <div className="flex flex-wrap items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-orange-500 to-amber-500 flex items-center justify-center text-white shadow-sm shadow-orange-500/10">
                <Compass className="w-4.5 h-4.5" />
              </div>
              <h2 className="text-lg font-black text-stone-900 tracking-wider">AI Knowledge Navigator</h2>
              <span className="text-[9px] font-black uppercase tracking-wider bg-orange-500 text-white px-2 py-0.5 rounded-lg shadow-sm">MỤC TIÊU</span>
              <select
                value={selectedGoalId}
                onChange={(e) => setSelectedGoalId(e.target.value)}
                className="font-extrabold text-stone-850 text-xs border border-stone-200 rounded-xl px-3 py-1 bg-white hover:bg-stone-50 cursor-pointer focus:outline-none shadow-sm"
              >
                {roadmapGoals.map((g: any) => (
                  <option key={g.id} value={g.id}>{g.title}</option>
                ))}
              </select>

              {studentGroups.length >= 1 && (
                <div className="flex items-center gap-1.5">
                  <span className="text-[9px] font-black uppercase tracking-wider bg-indigo-600 text-white px-2 py-0.5 rounded-lg shadow-sm">CHẾ ĐỘ</span>
                  <select
                    value={selectedGroupMode}
                    onChange={(e) => setSelectedGroupMode(e.target.value as 'public' | 'private')}
                    className="font-extrabold text-stone-850 text-xs border border-stone-200 rounded-xl px-3 py-1 bg-white hover:bg-stone-50 cursor-pointer focus:outline-none shadow-sm"
                  >
                    <option value="public">Công khai (Public)</option>
                    <option value="private">Riêng tư (Private)</option>
                  </select>

                  {selectedGroupMode === 'private' && studentGroups.length > 1 && (
                    <select
                      value={selectedGroupId}
                      onChange={(e) => setSelectedGroupId(e.target.value)}
                      className="font-extrabold text-stone-850 text-xs border border-stone-250 rounded-xl px-3 py-1 bg-white hover:bg-stone-50 cursor-pointer focus:outline-none shadow-sm"
                    >
                      {studentGroups.map((g: any) => (
                        <option key={g.id} value={g.id}>{g.name}</option>
                      ))}
                    </select>
                  )}
                </div>
              )}
            </div>
            
            <div className="text-[11.5px] text-stone-550 font-semibold flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>Tiến độ đạt mục tiêu:</span>
              <div className="w-28 h-2 bg-stone-100 rounded-full overflow-hidden border border-stone-200/50 inline-block mr-1">
                <div className="h-full bg-gradient-to-r from-emerald-400 to-teal-500 rounded-full transition-all duration-500" style={{ width: `${progressPercentage}%` }} />
              </div>
              <strong className="text-emerald-700 font-mono text-[12px]">{progressPercentage}%</strong>
              <span className="text-[10px] text-stone-400 font-medium italic">(* Chỉ tính bài đã AC trực tiếp)</span>
              <span className="text-stone-300">|</span>
              <span>Đã đạt <strong className="text-emerald-700 font-mono">{verifiedCompetenciesCount}</strong> / <strong className="text-stone-700 font-mono">{totalCompetenciesCount}</strong>. Còn <strong className="text-stone-700 font-mono">{remainingCompetenciesCount}</strong> để hoàn thành.</span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 items-center text-[10px] font-bold text-stone-600 lg:ml-auto">
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-100 shadow-sm">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              <span>Xác thực: <strong className="font-mono">{masteredCount}</strong></span>
            </div>
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-violet-50 text-violet-700 border border-violet-100 shadow-sm">
              <span className="w-1.5 h-1.5 rounded-full bg-violet-500" />
              <span>Suy luận: <strong className="font-mono">{inferredCount}</strong></span>
            </div>
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-orange-50 text-orange-700 border border-orange-100 shadow-sm">
              <span className="w-1.5 h-1.5 rounded-full bg-orange-500" />
              <span>Đang luyện: <strong className="font-mono">{learningCount}</strong></span>
            </div>
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-100 shadow-sm">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
              <span>Sẵn sàng: <strong className="font-mono">{readyCount}</strong></span>
            </div>
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-stone-100 text-stone-500 border border-stone-200">
              <span className="w-1.5 h-1.5 rounded-full bg-stone-400" />
              <span>Chưa mở: <strong className="font-mono">{lockedCount}</strong></span>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="bg-white border border-stone-200 rounded-3xl shadow-sm p-24 flex flex-col items-center justify-center space-y-4 flex-grow">
            <div className="w-10 h-10 border-4 border-orange-200 border-t-orange-600 rounded-full animate-spin" />
            <p className="text-xs text-stone-450 font-bold animate-pulse">Đang nạp cấu trúc cây và dữ liệu năng lực cá nhân hóa...</p>
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col lg:flex-row bg-white border border-stone-200 rounded-2xl shadow-lg overflow-hidden relative">
            
            <div className="flex-1 overflow-hidden flex items-center justify-center min-h-[500px] bg-stone-50 select-none relative border-r border-stone-200">
              
              <div 
                ref={canvasRef}
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                onMouseLeave={handleMouseLeave}
                className={`relative w-full h-full overflow-hidden select-none transition-colors ${
                  isDragging ? 'cursor-grabbing' : 'cursor-grab'
                }`}
              >
                <div 
                  className="w-full h-full relative"
                  style={{
                    transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                    transformOrigin: 'center center',
                    transition: isDragging ? 'none' : 'transform 0.15s ease-out',
                  }}
                >
                  <div 
                    className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-white/70 border border-stone-200 rounded-3xl overflow-hidden shadow-xl"
                    style={{
                      width: `${activeDimensions.width}px`,
                      height: `${activeDimensions.height}px`,
                    }}
                  >
                    <div className="absolute inset-0 select-none pointer-events-none opacity-[0.08]" style={{
                      backgroundImage: 'radial-gradient(#1e293b 1.5px, transparent 1.5px)',
                      backgroundSize: '24px 24px',
                    }} />

                    <svg className="absolute inset-0 w-full h-full pointer-events-none">
                      <defs>
                        <marker id="arrow-gray" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                          <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#cbd5e1" />
                        </marker>
                        <marker id="arrow-emerald" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                          <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#10b981" />
                        </marker>
                        <marker id="arrow-orange" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                          <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#f97316" />
                        </marker>
                        <marker id="arrow-red" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                          <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#ef4444" />
                        </marker>
                        <marker id="arrow-blue" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                          <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#3b82f6" />
                        </marker>
                        <marker id="arrow-violet" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                          <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#8b5cf6" />
                        </marker>
                      </defs>

                      {graphData.edges && graphData.edges
                        .filter((edge: any) => 
                          (goal.requiredCompetencies || []).some((rc: any) => rc.topicId === edge.from) && 
                          (goal.requiredCompetencies || []).some((rc: any) => rc.topicId === edge.to)
                        )
                        .map((edge: any, idx: number) => {
                        const startNode = activeCoordinates[edge.from];
                        const endNode = activeCoordinates[edge.to];
                        if (!startNode || !endNode) return null;

                        const { start, end, isHorizontal } = getConnectionPoints(startNode, endNode, 140, 68);

                        let cp1x = start.x;
                        let cp1y = start.y;
                        let cp2x = end.x;
                        let cp2y = end.y;

                        if (isHorizontal) {
                          const dx = end.x - start.x;
                          const offset = Math.min(80, dx * 0.45);
                          cp1x = start.x + offset;
                          cp2x = end.x - offset;
                        } else {
                          const dy = end.y - start.y;
                          const offset = Math.min(40, dy * 0.45);
                          cp1y = start.y + offset;
                          cp2y = end.y - offset;
                        }

                        const recFrom = topicsAny.find(t => t.id === edge.from);
                        const recTo = topicsAny.find(t => t.id === edge.to);

                        const fromMastered = recFrom ? (((recFrom.evidence || []).includes('direct_practice') && (recFrom.mastery * recFrom.confidence) >= 0.70)) : false;
                        const toMastered = recTo ? (((recTo.evidence || []).includes('direct_practice') && (recTo.mastery * recTo.confidence) >= 0.70)) : false;

                        const fromInferred = recFrom ? ((recFrom.evidence || []).includes('descendant_inference')) : false;
                        const toInferred = recTo ? ((recTo.evidence || []).includes('descendant_inference')) : false;

                        const fromUnlocked = recFrom?.unlocked || false;
                        const toUnlocked = recTo?.unlocked || false;

                        let strokeColor = '#e2e8f0';
                        let markerId = 'arrow-gray';
                        let strokeWidth = 1.8;
                        let strokeDash = undefined;
                        let extraClass = '';

                        const isHovered = hoveredTopicId === edge.from || hoveredTopicId === edge.to;
                        const isSelected = selectedTopicId === edge.from || selectedTopicId === edge.to;

                        if (edge.type === 'frequently_confused') {
                          strokeColor = '#f87171';
                          markerId = 'arrow-red';
                          strokeDash = '3 3';
                        } else if (edge.type === 'related') {
                          strokeColor = '#60a5fa';
                          markerId = 'arrow-blue';
                          strokeDash = '3 3';
                        } else {
                          if (fromMastered && toMastered) {
                            strokeColor = '#10b981';
                            markerId = 'arrow-emerald';
                            strokeWidth = 2.4;
                          } else if (fromUnlocked && toUnlocked && (fromInferred || toInferred)) {
                            strokeColor = '#a78bfa';
                            markerId = 'arrow-violet';
                            strokeWidth = 2.0;
                            strokeDash = '4 3';
                          } else if (fromMastered && toUnlocked && !toMastered) {
                            strokeColor = '#f97316';
                            markerId = 'arrow-orange';
                            strokeWidth = 2.4;
                            strokeDash = '5 4';
                            extraClass = 'animate-dashflow';
                          } else if (!fromUnlocked || !toUnlocked) {
                            strokeColor = '#cbd5e1';
                            markerId = 'arrow-gray';
                            strokeDash = '4 4';
                            strokeWidth = 1.5;
                          } else {
                            strokeColor = '#94a3b8';
                            markerId = 'arrow-gray';
                            strokeWidth = 1.8;
                          }
                        }

                        if (isHovered || isSelected) {
                          strokeColor = '#f97316';
                          if (markerId === 'arrow-gray') markerId = 'arrow-orange';
                          strokeWidth += 1.5;
                          strokeDash = undefined;
                          extraClass = '';
                        }

                        return (
                          <path
                            key={`edge-${idx}`}
                            d={`M ${start.x} ${start.y} C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${end.x} ${end.y}`}
                            fill="none"
                            stroke={strokeColor}
                            strokeWidth={strokeWidth}
                            strokeDasharray={strokeDash}
                            markerEnd={`url(#${markerId})`}
                            className={`transition-all duration-300 ${extraClass}`}
                            style={{ filter: (isHovered || isSelected) ? 'drop-shadow(0 0 3px rgba(249, 115, 22, 0.4))' : 'none' }}
                          />
                        );
                      })}
                    </svg>

                    {graphData.nodes && graphData.nodes
                      .filter((node: any) => (goal.requiredCompetencies || []).some((rc: any) => rc.topicId === node.id))
                      .map((node: any) => {
                      const coord = activeCoordinates[node.id];
                      if (!coord) return null;

                      const rec = topicsAny.find(t => t.id === node.id);
                      const isSelected = selectedTopicId === node.id;
                      
                      const isUnlocked = rec?.unlocked || false;
                      const hasInference = rec?.evidence?.includes('descendant_inference') || false;
                      const hasDirectEvidence = rec?.evidence?.includes('direct_practice') || false;
                      const rawMastery = rec ? rec.mastery : 0.0;
                      const confidence = rec ? rec.confidence : 0.0;
                      const effMastery = rawMastery * confidence;
                      const isMastered = hasDirectEvidence && effMastery >= 0.70;

                      const isFrontier = frontierTopicIds.includes(node.id);

                      let statusLabel = 'Chưa mở';
                      let statusColor = 'text-stone-400 bg-stone-100 border-stone-200/50';
                      
                      if (isUnlocked) {
                        if (isMastered) {
                          statusLabel = 'Xác thực';
                          statusColor = 'text-emerald-700 bg-emerald-50 border-emerald-200';
                        } else if (hasInference) {
                          statusLabel = 'Suy luận';
                          statusColor = 'text-violet-700 bg-violet-50 border-violet-200';
                        } else if (rawMastery > 0.0 || (rec?.evidence || []).includes('direct_practice')) {
                          statusLabel = 'Đang luyện';
                          statusColor = 'text-orange-700 bg-orange-50 border-orange-200';
                        } else {
                          statusLabel = 'Sẵn sàng';
                          statusColor = 'text-blue-700 bg-blue-50 border-blue-200';
                        }
                      }

                      let cardClass = 'bg-stone-100/40 border-stone-200/50 text-stone-400 opacity-60 cursor-not-allowed';
                      let barColor = 'bg-stone-300';
                      let progressWidth = 0;

                      if (isUnlocked) {
                        progressWidth = Math.round(effMastery * 100);
                        const isLearning = rawMastery > 0.0 || (rec?.evidence || []).includes('direct_practice');
                        
                        if (isMastered) {
                          cardClass = 'bg-emerald-50/70 hover:bg-emerald-50 border-emerald-300 text-emerald-950 shadow-sm shadow-emerald-500/5 hover:scale-[1.04]';
                          barColor = 'bg-emerald-500';
                        } else if (hasInference) {
                          cardClass = 'bg-violet-50/70 hover:bg-violet-50 border-violet-300 text-violet-950 shadow-sm shadow-violet-500/5 hover:scale-[1.04]';
                          barColor = 'bg-violet-400';
                        } else if (isFrontier) {
                          cardClass = 'bg-orange-50/80 hover:bg-orange-50 border-[snow] text-orange-950 ring-2 ring-orange-500/30 shadow-md shadow-orange-500/10 scale-[1.02] hover:scale-[1.05]';
                          barColor = 'bg-orange-500';
                        } else if (isLearning) {
                          cardClass = 'bg-amber-50/70 hover:bg-amber-50 border-[snow] text-amber-950 shadow-sm shadow-amber-500/5 hover:scale-[1.04]';
                          barColor = 'bg-amber-500';
                        } else {
                          cardClass = 'bg-white hover:bg-stone-50 border-stone-300 text-stone-850 shadow-sm hover:scale-[1.04]';
                          barColor = 'bg-stone-500';
                        }
                      }

                      if (isSelected) {
                        cardClass += ' scale-[1.02]';
                      }

                      return (
                        <button
                          key={node.id}
                          onClick={() => isUnlocked && setSelectedTopicId(node.id)}
                          onMouseEnter={() => isUnlocked && setHoveredTopicId(node.id)}
                          onMouseLeave={() => isUnlocked && setHoveredTopicId(null)}
                          className={`absolute w-[140px] h-[68px] p-2.5 rounded-2xl border flex flex-col justify-between text-left transition-all backdrop-blur-md select-none outline-none focus:outline-none ${cardClass} ${
                            isUnlocked ? 'cursor-pointer' : 'cursor-not-allowed'
                          }`}
                          style={{
                            left: coord.x,
                            top: coord.y,
                            transform: 'translate(-50%, -50%)',
                          }}
                        >
                          <div className="flex justify-between items-start gap-1 w-full leading-none">
                            <span className="text-[10.5px] font-black line-clamp-2 leading-tight flex-1 text-left">
                              {node.name}
                            </span>
                            {!isUnlocked ? (
                              <Lock className="w-2.5 h-2.5 shrink-0 text-stone-450 mt-0.5" />
                            ) : isMastered ? (
                              <Check className="w-2.5 h-2.5 shrink-0 text-emerald-600 font-extrabold mt-0.5" />
                            ) : hasInference ? (
                              <Sparkles className="w-2.5 h-2.5 shrink-0 text-indigo-655 animate-pulse mt-0.5" />
                            ) : isFrontier ? (
                              <Compass className="w-2.5 h-2.5 shrink-0 text-orange-655" />
                            ) : null}
                          </div>

                          <div className="w-full space-y-1">
                            <div className="flex justify-between items-center text-[7px] font-bold text-stone-450 uppercase leading-none">
                              <span>Lvl {node.level}</span>
                              <span className={`px-1 py-0.5 rounded-[4px] text-[6.5px] font-black leading-none ${statusColor} border`}>
                                {statusLabel}
                              </span>
                            </div>
                            {isUnlocked && (
                              <div className="w-full h-1 bg-stone-100 border border-stone-200/30 rounded-full overflow-hidden">
                                <div className={`h-full rounded-full ${barColor}`} style={{ width: `${progressWidth}%` }} />
                              </div>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="absolute bottom-4 left-4 flex items-center gap-1 bg-white border border-stone-200 p-1 rounded-xl shadow-md z-10">
                  <button
                    onClick={handleZoomOut}
                    className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-stone-100 text-stone-750 font-black text-xs transition-all border-none bg-transparent cursor-pointer active:scale-95"
                    title="Thu nhỏ (-)"
                  >
                    -
                  </button>
                  <span className="text-[10px] font-black text-stone-500 min-w-[36px] text-center select-none font-mono font-bold">
                    {Math.round(zoom * 100)}%
                  </span>
                  <button
                    onClick={handleZoomIn}
                    className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-stone-100 text-stone-750 font-black text-xs transition-all border-none bg-transparent cursor-pointer active:scale-95"
                    title="Phóng to (+)"
                  >
                    +
                  </button>
                  <div className="w-[1px] h-4 bg-stone-200 mx-1" />
                  <button
                    onClick={handleZoomReset}
                    className="px-2 h-7 flex items-center justify-center rounded-lg hover:bg-stone-105 text-stone-550 hover:text-stone-850 font-extrabold text-[9px] uppercase transition-all border-none bg-transparent cursor-pointer active:scale-95"
                    title="Đặt lại chế độ xem"
                  >
                    Đặt lại
                  </button>
                </div>
              </div>
            </div>

            <div className="w-full lg:w-[380px] h-full flex-shrink-0 flex flex-col bg-white border-l border-stone-200 overflow-y-auto text-left select-none shadow-2xl relative">
              <div className="p-4 flex flex-col flex-grow min-h-0">
                <div className="flex-1 flex flex-col min-h-0 text-left">
                  <div className="flex-shrink-0 pb-3 border-b border-stone-200">
                    <h4 className="text-[10px] font-black uppercase text-stone-455 tracking-wider flex items-center gap-1.5 select-none">
                      <Award className="w-3.5 h-3.5 text-orange-500" />
                      Bảng kiểm chuẩn đầu ra
                    </h4>
                    <p className="text-[11.5px] text-stone-550 leading-normal font-semibold mt-1 select-none">
                      Hãy nhấp trực tiếp vào bất kỳ mục năng lực nào dưới đây để mở giao diện xem chi tiết và bài tập ôn luyện.
                    </p>
                  </div>

                  <div className="flex-1 overflow-y-auto min-h-0 py-3 space-y-4 pr-1">
                    {(() => {
                      const groupedReqs: Record<number, typeof goal.requiredCompetencies> = {};
                      (goal.requiredCompetencies || []).forEach((r: any) => {
                        if (!groupedReqs[r.weight]) {
                          groupedReqs[r.weight] = [];
                        }
                        groupedReqs[r.weight].push(r);
                      });

                      const weightTitles: Record<number, { title: string; badge: string }> = {
                        1: { title: 'Nền tảng & Cơ sở (Trọng số 1)', badge: 'bg-stone-100 text-stone-600' },
                        2: { title: 'Trung cấp & Phổ biến (Trọng số 2)', badge: 'bg-orange-50 text-orange-700' },
                        3: { title: 'Nâng cao & Chuyên sâu (Trọng số 3)', badge: 'bg-violet-50 text-violet-700' },
                        4: { title: 'Cực hạn & Phức tạp (Trọng số 4)', badge: 'bg-red-50 text-red-750' },
                      };

                      const renderGroup = (title: string, list: typeof goal.requiredCompetencies, badgeClass: string) => {
                        return (
                          <div className="space-y-1.5" key={title}>
                            <div className="flex items-center gap-1.5 select-none">
                              <span className={`text-[8.5px] font-black uppercase px-1.5 py-0.5 rounded ${badgeClass}`}>
                                {title}
                              </span>
                            </div>
                            <div className="space-y-1">
                              {list.map((req: any) => {
                                const rec = topicsAny.find(t => t.id === req.topicId);
                                let statusText = 'Chưa mở khóa';
                                let statusColor = 'text-stone-400';
                                let statusBg = 'bg-stone-50 border-stone-150';
                                let statusIcon = <Lock className="w-3 h-3 text-stone-400" />;

                                if (rec && rec.unlocked) {
                                  const hasInference = ((rec.evidence || []).includes('descendant_inference'));
                                  const hasDirectEv = ((rec.evidence || []).includes('direct_practice'));
                                  const effMastery = rec.mastery * rec.confidence;
                                  const isVerified = hasDirectEv && effMastery >= 0.70;

                                  if (isVerified) {
                                    statusText = 'Đã xác thực';
                                    statusColor = 'text-emerald-700';
                                    statusBg = 'bg-emerald-50/60 border-emerald-250 hover:border-emerald-350';
                                    statusIcon = <Check className="w-3 h-3 text-emerald-600 font-black" />;
                                  } else if (hasInference) {
                                    statusText = 'Đang suy luận';
                                    statusColor = 'text-violet-700';
                                    statusBg = 'bg-violet-50/60 border-violet-200 hover:border-violet-300';
                                    statusIcon = <Compass className="w-3 h-3 text-violet-500 animate-spin-slow" />;
                                  } else if (rec.mastery > 0.0 || (rec.evidence || []).includes('direct_practice')) {
                                    statusText = 'Đang luyện tập';
                                    statusColor = 'text-orange-700';
                                    statusBg = 'bg-orange-50/60 border-orange-200 hover:border-orange-300';
                                    statusIcon = <span className="w-1.5 h-1.5 rounded-full bg-orange-500" />;
                                  } else {
                                    statusText = 'Sẵn sàng học';
                                    statusColor = 'text-blue-700';
                                    statusBg = 'bg-blue-50/60 border-blue-200 hover:border-blue-300';
                                    statusIcon = <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />;
                                  }
                                }

                                const displayName = rec ? rec.name : req.topicId;

                                return (
                                  <div
                                    key={req.topicId}
                                    onClick={() => rec && setSelectedTopicId(rec.id)}
                                    className={`flex items-center justify-between p-2 border rounded-xl cursor-pointer transition-all active:scale-[0.98] ${statusBg}`}
                                  >
                                    <span className="font-extrabold text-[11px] text-stone-850 hover:underline">
                                      {displayName}
                                    </span>
                                    <span className="flex items-center gap-1.5 select-none font-mono text-[9px] font-black">
                                      <span className={`${statusColor} flex items-center justify-center`}>
                                        {statusIcon}
                                      </span>
                                      <span className={`${statusColor} uppercase`}>{statusText}</span>
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      };

                      return (
                        <div className="space-y-4">
                          {Object.keys(groupedReqs).map(weightStr => {
                            const weight = parseInt(weightStr);
                            const list = groupedReqs[weight];
                            const meta = weightTitles[weight] || { title: `Trọng số ${weight}`, badge: 'bg-stone-50 text-stone-500' };
                            return renderGroup(meta.title, list, meta.badge);
                          })}
                        </div>
                      );
                    })()}
                  </div>
                </div>
              </div>
            </div>

          </div>
        )}
      </main>

      {selectedTopicId && (() => {
        const rec = topicsAny.find(t => t.id === selectedTopicId);
        const topicMeta = roadmapTopics.find(t => t.id === selectedTopicId) || { description: 'Chủ đề lý thuyết và bài tập giải thuật.', coreIdea: '', subtopics: [] };

        if (!rec) return null;

        const isUnlocked = rec.unlocked;
        const hasInference = ((rec.evidence || []).includes('descendant_inference'));
        const hasDirectEvidence = ((rec.evidence || []).includes('direct_practice'));
        const effMastery = rec.mastery * rec.confidence;
        const isMastered = hasDirectEvidence && effMastery >= 0.70;

        const topicProblems = problems.filter((p: any) => getTopicIdsForProblem(p.category, p.title, roadmapTopics).includes(rec.id));

        const getSubtopicProgress = (subName: string) => {
          const subProbs = topicProblems.filter((p: any) => {
            const pSub = p.subtopic || '';
            const sName = subName.toLowerCase().trim();
            return pSub.toLowerCase().trim() === sName || (p.title || '').toLowerCase().includes(sName);
          });
          const total = subProbs.length;
          const solved = subProbs.filter((p: any) => p.isSolved).length;
          const progress = total > 0 ? Math.round((solved / total) * 100) : 0;
          return { progress, total, solved };
        };

        const sortedTopicProblems = [...topicProblems].sort((a: any, b: any) => {
          if (a.isSolved && !b.isSolved) return 1;
          if (!a.isSolved && b.isSolved) return -1;
          return 0;
        });

        const baseSubtopicProblems = sortedTopicProblems.filter((prob: any) => {
          if (modalSelectedSubtopic !== 'ALL') {
            const probSub = (prob.subtopic || '').toLowerCase().trim();
            const targetSub = modalSelectedSubtopic.toLowerCase().trim();
            const matchDirect = probSub === targetSub;
            const matchTitle = (prob.title || '').toLowerCase().includes(targetSub);
            if (!matchDirect && !matchTitle) return false;
          }
          return true;
        });

        const subtopicTotalCount = baseSubtopicProblems.length;
        const subtopicUnsolvedCount = baseSubtopicProblems.filter(p => !p.isSolved).length;
        const subtopicSolvedCount = baseSubtopicProblems.filter(p => p.isSolved).length;

        const filteredTopicProblems = baseSubtopicProblems.filter((prob: any) => {
          if (modalStatusFilter === 'SOLVED' && !prob.isSolved) return false;
          if (modalStatusFilter === 'UNSOLVED' && prob.isSolved) return false;

          if (modalSearchQuery.trim() !== '') {
            const q = modalSearchQuery.toLowerCase().trim();
            const matchTitle = (prob.title || '').toLowerCase().includes(q);
            const matchSub = (prob.subtopic || prob.category || '').toLowerCase().includes(q);
            if (!matchTitle && !matchSub) return false;
          }

          return true;
        });

        let currentStatusLabel = 'Chưa mở khóa: 0%';
        let currentStatusColor = 'text-stone-450 bg-stone-100 border-stone-200/50';
        if (isUnlocked) {
          const percent = Math.round(effMastery * 100);
          if (isMastered) {
            currentStatusLabel = `Đã xác thực: ${percent}%`;
            currentStatusColor = 'text-emerald-700 bg-emerald-50 border-emerald-250';
          } else if (hasInference) {
            currentStatusLabel = `Đang suy luận: ${percent}%`;
            currentStatusColor = 'text-violet-700 bg-violet-50 border-violet-200';
          } else if (rec.mastery > 0.0 || (rec.evidence || []).includes('direct_practice')) {
            currentStatusLabel = `Đang luyện tập: ${percent}%`;
            currentStatusColor = 'text-orange-700 bg-orange-50 border-orange-200';
          } else {
            currentStatusLabel = `Sẵn sàng học: ${percent}%`;
            currentStatusColor = 'text-blue-700 bg-blue-50 border-blue-200';
          }
        }

        const neededProblems = isMastered ? 0 : Math.max(1, Math.round((0.75 - effMastery) * 4));
        const solvedCount = rec.solvedCount || 0;
        const attemptedCount = rec.attemptedCount || 0;
        const wrongSubmissions = rec.wrongSubmissions || 0;
        const totalSubmissions = rec.totalSubmissions || 0;
        const masteryPercentage = Math.round(rec.mastery * 100);
        const effMasteryPercentage = Math.round(effMastery * 100);

        const aiBullets: { icon: string; title: string; desc: string }[] = [];
        if (!isUnlocked) {
          aiBullets.push({
            icon: '🔒',
            title: 'Trạng thái truy cập',
            desc: 'Chủ đề này hiện đang khóa. Bạn cần hoàn thành các bài tập tiên quyết bắt buộc trước.',
          });
          aiBullets.push({
            icon: '🎯',
            title: 'Khuyến nghị của AI',
            desc: 'Hãy luyện tập các chủ đề tiên quyết để tích lũy đủ độ thành thạo và mở khóa.',
          });
        } else if (isMastered) {
          aiBullets.push({
            icon: '✅',
            title: 'Đánh giá năng lực',
            desc: `Bạn đã giải đúng thành công ${solvedCount}/${attemptedCount} bài tập đã thử sức (tổng số ${totalSubmissions} lượt nộp bài).`,
          });
          aiBullets.push({
            icon: '⚡',
            title: 'Chỉ số thành thạo',
            desc: `Độ thành thạo thực tế đạt tối đa ${effMasteryPercentage}%. Tỷ lệ chính xác ở mức xuất sắc.`,
          });
          aiBullets.push({
            icon: '🚀',
            title: 'Khuyến nghị tiếp theo',
            desc: 'Bạn đã hoàn toàn làm chủ kiến thức này. Hãy thử sức các chủ đề nâng cao phía sau!',
          });
        } else if (hasInference) {
          aiBullets.push({
            icon: '🔍',
            title: 'Suy luận năng lực',
            desc: 'Hệ thống suy luận bạn có năng lực ở chủ đề này do đã giải thành công các bài tập nâng cao liên quan.',
          });
          aiBullets.push({
            icon: '📝',
            title: 'Thực tế nộp bài',
            desc: 'Hiện tại bạn chưa có bài giải trực tiếp nào thuộc nhóm này (0 bài trực tiếp).',
          });
          aiBullets.push({
            icon: '💡',
            title: 'Khuyến nghị của AI',
            desc: 'Hãy giải thử 1-2 bài ở đây để AI chính thức xác thực năng lực và nâng độ tin cậy lên ≥70%.',
          });
        } else if (rec.mastery > 0.0 || (rec.evidence || []).includes('direct_practice')) {
          const wrongText = wrongSubmissions > 0 ? ` (trong đó có ${wrongSubmissions} lượt nộp sai/lỗi)` : '';
          aiBullets.push({
            icon: '🎯',
            title: 'Trạng thái luyện tập',
            desc: `Đã giải thành công ${solvedCount}/${attemptedCount} bài đã thử sức (tổng số ${totalSubmissions} lượt nộp bài${wrongText}).`,
          });
          aiBullets.push({
            icon: '📊',
            title: 'Độ tin cậy mô hình',
            desc: `Độ thành thạo đạt ${masteryPercentage}%, nhưng độ tin cậy mô hình mới ở mức ${Math.round(rec.confidence * 100)}%.`,
          });
          aiBullets.push({
            icon: '💪',
            title: 'Mục tiêu AI đề xuất',
            desc: `Hãy giải đúng liên tiếp khoảng ${neededProblems} bài tập nữa để AI chính thức xác thực đạt ≥70%.`,
          });
        } else {
          aiBullets.push({
            icon: '🚀',
            title: 'Sẵn sàng luyện tập',
            desc: 'Chủ đề đã mở khóa. Bạn chưa có lượt nộp bài nào tại đây.',
          });
          aiBullets.push({
            icon: '💡',
            title: 'Khuyến nghị của AI',
            desc: 'Hãy bắt đầu giải bài tập Dễ nhất dưới đây để AI thu thập dữ liệu và bắt đầu phân tích năng lực.',
          });
        }

        const weakPrereqs = (rec.prerequisites || []).map((pre: any) => {
          const preRec = topicsAny.find(t => t.id === pre.topicId);
          const preEff = preRec ? preRec.mastery * preRec.confidence : 0.0;
          return {
            id: pre.topicId,
            name: preRec?.name || pre.topicId,
            mastery: Math.round(preEff * 100),
            required: Math.round(pre.minMastery * 100),
            isWeak: preEff < pre.minMastery,
          };
        }).filter((p: any) => p.isWeak);

        const subtopicsList = topicMeta.subtopics || [];

        return (
          <div 
            className="fixed inset-0 z-[9999] bg-stone-900/65 backdrop-blur-md flex items-center justify-center p-4 sm:p-8 select-none animate-in fade-in duration-200"
            onClick={(e) => {
              if (e.target === e.currentTarget) setSelectedTopicId(null);
            }}
          >
            <div className="bg-white border border-stone-200/90 rounded-3xl shadow-2xl w-full max-w-6xl w-[94vw] max-h-[88vh] flex flex-col overflow-hidden relative text-left my-auto">
              
              <div className="px-6 py-3.5 border-b border-stone-200 flex justify-between items-center bg-stone-50/90 backdrop-blur-md shrink-0">
                <div className="flex items-center gap-2.5">
                  <span className="text-[11px] font-black uppercase tracking-wider bg-gradient-to-r from-orange-500 to-amber-500 text-white px-2.5 py-0.5 rounded-lg shadow-2xs">
                    CẤP ĐỘ {rec.level}
                  </span>
                  <h3 className="text-lg font-black text-stone-900 tracking-tight">{rec.name}</h3>
                  <span className={`px-2.5 py-0.5 rounded-lg text-xs font-extrabold border ${currentStatusColor}`}>
                    {currentStatusLabel}
                  </span>
                </div>
                
                <button
                  onClick={() => setSelectedTopicId(null)}
                  className="w-9 h-9 rounded-full bg-stone-150 hover:bg-stone-200 flex items-center justify-center text-stone-700 font-bold transition-all border-none cursor-pointer active:scale-95 shadow-2xs"
                  title="Đóng cửa sổ"
                >
                  ✕
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 min-h-0">
                
                <div className="lg:col-span-4 space-y-4 border-r border-stone-150 pr-0 lg:pr-6">
                  
                  <div className="p-4 bg-orange-500/[0.03] border border-orange-200/50 rounded-2xl space-y-2">
                    <h4 className="text-xs font-black uppercase tracking-wider text-orange-600 flex items-center gap-1.5">
                      🎯 Mô tả chủ đề & Mục tiêu
                    </h4>
                    <p className="text-xs text-stone-700 font-semibold leading-relaxed">
                      {topicMeta.description}
                    </p>

                    {topicMeta.coreIdea && (
                      <div className="pt-2 border-t border-orange-200/30 space-y-1">
                        <span className="text-[10px] font-black uppercase text-stone-400 tracking-wider block">Từ khóa cốt lõi</span>
                        <div className="flex flex-wrap gap-1">
                          {topicMeta.coreIdea.split(',').map((concept: string, idx: number) => (
                            <span key={idx} className="px-2 py-0.5 rounded-md bg-white border border-orange-200/80 text-stone-700 font-mono text-[10px] font-bold shadow-2xs">
                              {concept.trim()}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="p-3 bg-stone-50 border border-stone-200/80 rounded-xl space-y-1.5">
                    <div className="flex justify-between items-center text-[10.5px]">
                      <span className="font-bold uppercase text-stone-500 tracking-wider">Mức độ thành thạo thực tế</span>
                      <span className="font-mono font-black text-emerald-600 text-xs">{Math.round(effMastery * 100)}%</span>
                    </div>
                    <div className="w-full h-1.5 bg-stone-200 rounded-full overflow-hidden">
                      <div className="h-full bg-gradient-to-r from-emerald-400 to-teal-500 rounded-full transition-all duration-500" style={{ width: `${Math.round(effMastery * 100)}%` }} />
                    </div>
                  </div>

                  <div className="p-4 bg-gradient-to-br from-indigo-50/50 via-white to-purple-50/30 border border-indigo-200/80 rounded-2xl space-y-2.5 shadow-2xs">
                    <h4 className="text-xs font-black uppercase tracking-wider text-indigo-700 flex items-center gap-1.5 border-b border-indigo-150/70 pb-2">
                      <Sparkles className="w-4 h-4 text-indigo-500 fill-indigo-100" /> AI Nhận Định Năng Lực
                    </h4>
                    <div className="space-y-2">
                      {aiBullets.map((bullet, bIdx) => (
                        <div key={bIdx} className="flex items-start gap-2 text-xs">
                          <span className="shrink-0 text-sm select-none">{bullet.icon}</span>
                          <div className="space-y-0.5">
                            <span className="font-bold text-stone-850 block text-[11.5px]">{bullet.title}:</span>
                            <p className="text-stone-650 leading-relaxed text-[11px] font-semibold">{bullet.desc}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {isUnlocked && (weakPrereqs.length > 0 || (rec.failureHistory || []).length > 0) && (
                    <div className="space-y-2">
                      <h4 className="text-xs font-black uppercase tracking-wider text-red-600 flex items-center gap-1">
                        ⚠️ Điều Cần Lưu Ý & Cảnh Báo Lỗi
                      </h4>
                      <div className="space-y-2">
                        {weakPrereqs.map((wp: any, idx: number) => (
                          <div key={idx} className="p-3 bg-red-50/70 border border-red-200 rounded-xl text-xs text-stone-800 space-y-1">
                            <p className="font-bold text-red-700">• Kiến thức tiên quyết còn yếu:</p>
                            <p className="text-stone-650 leading-relaxed font-semibold pl-2">
                              Bạn nên ôn tập chủ đề{' '}
                              <button
                                onClick={() => { setSelectedTopicId(null); focusOnNode(wp.id); }}
                                className="text-orange-600 font-black underline cursor-pointer border-none bg-transparent p-0"
                              >
                                "{wp.name}"
                              </button>{' '}
                              (hiện đạt {wp.mastery}% / yêu cầu {wp.required}%).
                            </p>
                          </div>
                        ))}

                        {(rec.failureHistory || []).map((fail: any, idx: number) => {
                          let verdictName = fail.verdict;
                          let verdictGuide = 'Rà soát kỹ thuật toán và trường hợp biên.';
                          if (fail.verdict === 'TIME_LIMIT_EXCEEDED') {
                            verdictName = 'Quá Thời Gian Chạy (TLE - Time Limit Exceeded)';
                            verdictGuide = 'Tối ưu độ phức tạp thuật toán O(N) thay vì O(N^2), dùng I/O nhanh std::cin.tie(NULL).';
                          } else if (fail.verdict === 'WRONG_ANSWER') {
                            verdictName = 'Sai Kết Quả (WA - Wrong Answer)';
                            verdictGuide = 'Kiểm tra điều kiện biên (n=0,1, âm), rà soát kiểu dữ liệu số nguyên int64_t/long long.';
                          } else if (fail.verdict === 'RUNTIME_ERROR') {
                            verdictName = 'Lỗi Thực Thi (RTE - Runtime Error)';
                            verdictGuide = 'Tránh chỉ số mảng vượt phạm vi khai báo (Out of Bounds) hoặc chia cho số 0.';
                          }

                          const failedProbs = topicProblems.filter((p: any) => !p.isSolved);
                          const sampleProbTitles = failedProbs.slice(0, 2).map((p: any) => `"${p.title}"`).join(', ');

                          return (
                            <div key={`fail-${idx}`} className="p-3.5 bg-amber-50/90 border border-amber-250 rounded-xl text-xs text-stone-800 space-y-1.5 shadow-2xs">
                              <p className="font-bold text-amber-900 flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-amber-600 shrink-0" />
                                <span>Cảnh báo lỗi cụ thể: <strong className="font-black underline">{verdictName}</strong></span>
                              </p>
                              <div className="pl-3 space-y-1 text-[11px] text-stone-700 font-semibold leading-relaxed">
                                <p>
                                  • <strong>Số lần vi phạm:</strong> Đã gặp lỗi này <strong className="font-mono text-amber-900 bg-amber-100 px-1.5 py-0.5 rounded font-black">{fail.count} lần</strong> trong các bài giải gần đây.
                                </p>
                                {sampleProbTitles && (
                                  <p>
                                    • <strong>Bài tập bị dính lỗi:</strong> Các bài như {sampleProbTitles}.
                                  </p>
                                )}
                                <p className="text-amber-800">
                                  • <strong>Chỉ dẫn khắc phục:</strong> {verdictGuide}
                                </p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                <div className="lg:col-span-8 space-y-4 flex flex-col min-h-0">
                  
                  <div className="space-y-3 pb-2 border-b border-stone-200 shrink-0">
                    
                    {subtopicsList.length > 0 && (
                      <div className="space-y-1">
                        <span className="text-[10px] font-black uppercase text-stone-400 tracking-wider block">
                          📌 Chọn dạng bài để lọc bài tập (Cuộn ngang để xem tất cả):
                        </span>
                        <div className="flex items-center gap-2 overflow-x-auto py-1 px-1 rounded-2xl bg-stone-50 border border-stone-200/80 [scrollbar-width:thin] [::-webkit-scrollbar]:h-1.5 [::-webkit-scrollbar-thumb]:bg-stone-300 [::-webkit-scrollbar-thumb]:rounded-full [::-webkit-scrollbar-track]:bg-stone-100">
                          <button
                            onClick={() => setModalSelectedSubtopic('ALL')}
                            className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition-all border cursor-pointer shrink-0 ${
                              modalSelectedSubtopic === 'ALL'
                                ? 'bg-orange-500 text-white border-orange-500 shadow-sm'
                                : 'bg-white text-stone-650 border-stone-200 hover:bg-stone-100'
                            }`}
                          >
                            Tất cả dạng bài ({sortedTopicProblems.length})
                          </button>

                          {subtopicsList.map((sub: string, i: number) => {
                            const { progress, total } = getSubtopicProgress(sub);
                            const isSelected = modalSelectedSubtopic.toLowerCase().trim() === sub.toLowerCase().trim();

                            return (
                              <button
                                key={i}
                                onClick={() => setModalSelectedSubtopic(isSelected ? 'ALL' : sub)}
                                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-extrabold border transition-all cursor-pointer shrink-0 ${
                                  isSelected
                                    ? 'bg-orange-500 text-white border-orange-500 shadow-sm'
                                    : progress === 100
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-250 hover:bg-emerald-100/60'
                                    : progress > 0
                                    ? 'bg-orange-50 text-orange-850 border-orange-200 hover:bg-orange-100/60'
                                    : 'bg-white text-stone-650 border-stone-200 hover:bg-stone-100'
                                }`}
                              >
                                <span>{sub}</span>
                                <span className={`font-mono text-[10px] font-black px-1.5 py-0.2 rounded ${
                                  isSelected ? 'bg-white/20 text-white' : 'bg-black/5 text-stone-700'
                                }`}>
                                  {total > 0 ? `${progress}%` : '0 bài'}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1">
                      
                      <div className="relative w-full sm:w-80 md:w-96 flex-1">
                        <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          placeholder="Tìm kiếm bài tập theo tên hoặc từ khóa..."
                          value={modalSearchQuery}
                          onChange={(e) => setModalSearchQuery(e.target.value)}
                          className="w-full bg-stone-50 border border-stone-200 rounded-xl pl-9 pr-3 py-2 text-xs text-stone-800 font-semibold focus:outline-none focus:border-orange-500 focus:bg-white transition-all shadow-2xs"
                        />
                      </div>

                      <div className="flex items-center gap-1.5 w-full sm:w-auto shrink-0">
                        {[
                          { id: 'ALL', label: `Tất cả (${subtopicTotalCount})` },
                          { id: 'UNSOLVED', label: `Chưa giải (${subtopicUnsolvedCount})` },
                          { id: 'SOLVED', label: `Đã xong (${subtopicSolvedCount})` },
                        ].map((btn) => (
                          <button
                            key={btn.id}
                            onClick={() => setModalStatusFilter(btn.id as any)}
                            className={`px-3 py-1.5 rounded-xl text-[11.5px] font-extrabold transition-all cursor-pointer border ${
                              modalStatusFilter === btn.id
                                ? 'bg-stone-900 text-white border-stone-900 shadow-sm'
                                : 'bg-stone-50 text-stone-650 border-stone-200 hover:bg-stone-100'
                            }`}
                          >
                            {btn.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="flex-1 overflow-y-auto min-h-0 space-y-2.5 pr-1">
                    {filteredTopicProblems.length === 0 ? (
                      <div className="py-12 text-center text-xs text-stone-400 italic bg-stone-50/50 border border-stone-200 rounded-2xl space-y-1">
                        <BookOpen className="w-6 h-6 text-stone-300 mx-auto mb-1" />
                        <p className="font-bold text-stone-500">Không tìm thấy bài tập phù hợp với bộ lọc hiện tại.</p>
                      </div>
                    ) : (
                      filteredTopicProblems.map((prob: any) => (
                        <div
                          key={prob.id}
                          className={`p-3 rounded-xl border transition-all flex items-center justify-between gap-3 ${
                            prob.isSolved
                              ? 'bg-emerald-50/40 border-emerald-200/80 hover:border-emerald-300'
                              : 'bg-white border-stone-200 hover:border-orange-400 hover:shadow-sm'
                          }`}
                        >
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex items-center gap-2">
                              <span className="font-extrabold text-[13px] text-stone-900 truncate">{prob.title}</span>
                              <span className="text-[11px] font-extrabold text-orange-600 font-mono">{Number(prob.points || 1).toFixed(1)}★</span>
                            </div>
                            <div className="flex items-center gap-2 text-stone-400 font-semibold text-[10.5px]">
                              <span className="bg-stone-100 text-stone-600 px-1.5 py-0.5 rounded font-mono text-[9.5px] font-bold">
                                {prob.subtopic || prob.category || 'Thuật toán'}
                              </span>
                              <span>•</span>
                              <span>Tỷ lệ AC: {prob.acRate || '100%'}</span>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {prob.isSolved ? (
                              <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 text-[9.5px] font-black rounded-md border border-emerald-250 flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" /> ĐÃ GIẢI
                              </span>
                            ) : null}

                            {prob.isSolved && (
                              <button
                                onClick={() => handleOpenHistory(prob.id, prob.title)}
                                className="px-2.5 py-1.5 rounded-lg text-[11.5px] font-extrabold transition-all cursor-pointer border border-stone-250 bg-white hover:bg-stone-100 text-stone-700 flex items-center gap-1.5 shadow-2xs active:scale-95"
                                title="Xem lịch sử các bài nộp"
                              >
                                <History className="w-3.5 h-3.5 text-stone-500" />
                                <span>Lịch sử</span>
                              </button>
                            )}

                            <button
                              onClick={() => handleStartPractice(prob.id)}
                              className={`px-3 py-1.5 rounded-lg text-[11.5px] font-extrabold transition-all cursor-pointer border-none shadow-2xs active:scale-95 ${
                                prob.isSolved
                                  ? 'bg-stone-150 hover:bg-stone-200 text-stone-700'
                                  : 'bg-gradient-to-r from-orange-500 to-red-600 text-white hover:opacity-95'
                              }`}
                            >
                              {prob.isSolved ? 'Luyện lại' : 'Làm ngay →'}
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              <div className="px-8 py-3 border-t border-stone-200 bg-stone-50 flex justify-between items-center text-xs font-bold text-stone-500 shrink-0">
                <span>Mô hình AI Knowledge Graph Arena • Đấu trường Lập trình Chống gian lận</span>
                <button
                  onClick={() => setSelectedTopicId(null)}
                  className="px-5 py-2 bg-white border border-stone-200 hover:bg-stone-100 text-stone-700 font-extrabold text-xs rounded-xl cursor-pointer transition-all shadow-2xs"
                >
                  Đóng cửa sổ
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {historyModalOpen && (
        <div 
          className="fixed inset-0 z-[10000] bg-stone-900/70 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 select-none animate-in fade-in duration-200"
          onClick={(e) => {
            if (e.target === e.currentTarget) setHistoryModalOpen(false);
          }}
        >
          <div className="bg-white border border-stone-200 rounded-3xl shadow-2xl w-full max-w-3xl flex flex-col overflow-hidden max-h-[85vh] relative text-left">
            <div className="px-6 py-4 border-b border-stone-200 flex justify-between items-center bg-stone-50/90 backdrop-blur-md shrink-0">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-orange-100 text-orange-600">
                  <History className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-stone-900 tracking-tight">Lịch Sử Nộp Bài Luyện Tập</h3>
                  <p className="text-[11px] text-stone-500 font-semibold">
                    Bài tập: <strong className="text-orange-600 font-bold">{historyProblemTitle}</strong> (ID: {historyProblemId})
                  </p>
                </div>
              </div>
              <button
                onClick={() => setHistoryModalOpen(false)}
                className="w-8 h-8 rounded-full bg-stone-150 hover:bg-stone-200 flex items-center justify-center text-stone-700 font-bold transition-all border-none cursor-pointer active:scale-95"
                title="Đóng"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4 min-h-0">
              {historyLoading ? (
                <div className="flex flex-col items-center justify-center py-12 text-stone-400 space-y-3">
                  <Loader2 className="w-8 h-8 animate-spin text-orange-500" />
                  <p className="text-xs font-bold uppercase tracking-wide">Đang tải lịch sử nộp bài...</p>
                </div>
              ) : historySubmissions.length === 0 ? (
                <div className="text-center py-12 text-stone-400 italic text-xs font-semibold bg-stone-50/50 border border-stone-200 rounded-2xl">
                  Bạn chưa có lượt nộp bài nào cho bài tập luyện tập này.
                </div>
              ) : selectedHistorySub ? (
                (() => {
                  let cleanSub = selectedHistorySub;
                  let aiFeedback: { overview?: string; strengths?: string[]; improvements?: string[] } | null = null;
                  const resBlock = selectedHistorySub.result;
                  if (resBlock?.detailedLogs) {
                    const parts = resBlock.detailedLogs.split('=== AI_FEEDBACK ===');
                    const cleanLogs = parts[0].trim();
                    const aiFeedbackPart = parts[1]?.trim();

                    if (aiFeedbackPart) {
                      aiFeedback = parseAiFeedback(aiFeedbackPart);
                    }

                    cleanSub = {
                      ...selectedHistorySub,
                      result: {
                        ...resBlock,
                        detailedLogs: cleanLogs
                      }
                    };
                  }

                  const subVerdict = cleanSub.result?.verdict || cleanSub.verdict || 'N/A';
                  const subScore = cleanSub.result?.score ?? cleanSub.score ?? 0;
                  const subRuntime = cleanSub.result?.runtimeMs ?? cleanSub.result?.executionTime ?? cleanSub.executionTime ?? 0;
                  const passedCases = cleanSub.result?.passedCases ?? 0;
                  const totalCases = cleanSub.result?.totalCases ?? 0;

                  return (
                    <div className="space-y-4 animate-in fade-in text-left">
                      <button
                        onClick={() => setSelectedHistorySub(null)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 border border-stone-300 hover:bg-stone-100 text-stone-750 font-bold text-xs rounded-xl transition-all cursor-pointer active:scale-95 shadow-2xs"
                      >
                        <ChevronLeft className="w-4 h-4" /> Quay lại danh sách lịch sử
                      </button>

                      <div className="p-4 bg-stone-50 border border-stone-200 rounded-2xl space-y-3 shadow-2xs">
                        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                          <div>
                            <span className="text-stone-500 font-semibold">Mã bài nộp: </span>
                            <span className="font-mono font-bold text-stone-800">{cleanSub.id}</span>
                          </div>
                          <div>
                            <span className="text-stone-500 font-semibold">Thời gian: </span>
                            <span className="font-semibold text-stone-800">{new Date(cleanSub.submittedAt || cleanSub.createdAt).toLocaleString('vi-VN')}</span>
                          </div>
                          <div>
                            <span className="text-stone-500 font-semibold">Ngôn ngữ: </span>
                            <span className="font-mono font-bold text-orange-600 uppercase">{cleanSub.language || 'cpp'}</span>
                          </div>
                        </div>

                        {cleanSub.result && (
                          <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 text-xs border-t border-stone-200/80 pt-3">
                            <div className="bg-white p-3 border border-stone-200 rounded-xl shadow-2xs">
                              <p className="text-[10px] text-stone-400 uppercase font-bold tracking-wider">PHÁN QUYẾT (VERDICT)</p>
                              <p className="font-black text-stone-900 mt-1 text-xs">{subVerdict}</p>
                            </div>
                            <div className="bg-white p-3 border border-stone-200 rounded-xl shadow-2xs">
                              <p className="text-[10px] text-stone-400 uppercase font-bold tracking-wider">ĐIỂM SỐ</p>
                              <p className="font-black text-stone-900 mt-1 text-xs">{subScore} điểm</p>
                            </div>
                            <div className="bg-white p-3 border border-stone-200 rounded-xl shadow-2xs">
                              <p className="text-[10px] text-stone-400 uppercase font-bold tracking-wider">THỜI GIAN CHẠY</p>
                              <p className="font-black text-stone-900 mt-1 text-xs">{subRuntime} ms</p>
                            </div>
                            <div className="bg-white p-3 border border-stone-200 rounded-xl shadow-2xs">
                              <p className="text-[10px] text-stone-400 uppercase font-bold tracking-wider">SỐ TESTCASE ĐẠT</p>
                              <p className="font-black text-stone-900 mt-1 text-xs">{passedCases} / {totalCases}</p>
                            </div>
                          </div>
                        )}

                        {cleanSub.result && (
                          <div className="space-y-1.5 mt-2">
                            <StructuredFeedbackView submission={cleanSub} />
                          </div>
                        )}
                      </div>

                      {aiFeedback && (
                        <div className="border border-purple-200/80 rounded-2xl bg-gradient-to-br from-purple-50/40 via-white/90 to-orange-50/30 shadow-2xs overflow-hidden animate-in fade-in duration-300">
                          <div className="px-4 py-2.5 bg-gradient-to-r from-purple-600 to-orange-500 flex items-center gap-2 text-white">
                            <Sparkles className="w-4 h-4 text-yellow-300 fill-yellow-300 animate-pulse" />
                            <span className="font-extrabold text-[11px] uppercase tracking-wider">AI Mentor Nhận xét & Đánh giá</span>
                          </div>

                          <div className="p-4 space-y-3.5">
                            {aiFeedback.overview && (
                              <div className="bg-purple-50/40 border border-purple-100 p-3 rounded-xl">
                                <p className="text-stone-800 text-xs leading-relaxed font-semibold italic text-left">
                                  "{aiFeedback.overview}"
                                </p>
                              </div>
                            )}

                            <div className="grid md:grid-cols-2 gap-3 text-left">
                              <div className="space-y-1.5">
                                <div className="flex items-center gap-1.5 text-emerald-700 font-extrabold text-[10.5px] uppercase tracking-wider">
                                  <ThumbsUp className="w-3.5 h-3.5 fill-emerald-100" />
                                  <span>✓ Điểm mạnh</span>
                                </div>
                                {aiFeedback.strengths && aiFeedback.strengths.length > 0 ? (
                                  <ul className="space-y-1 pl-1">
                                    {aiFeedback.strengths.map((str, idx) => (
                                      <li key={idx} className="flex items-start gap-1.5 text-[11px] text-stone-700 font-semibold">
                                        <span className="text-emerald-500 text-xs shrink-0">•</span>
                                        <span>{str}</span>
                                      </li>
                                    ))}
                                  </ul>
                                ) : (
                                  <p className="text-[11px] text-stone-400 italic">Không có ghi nhận đặc biệt.</p>
                                )}
                              </div>

                              <div className="space-y-1.5">
                                <div className="flex items-center gap-1.5 text-amber-700 font-extrabold text-[10.5px] uppercase tracking-wider">
                                  <AlertCircle className="w-3.5 h-3.5 fill-amber-100" />
                                  <span>⚠ Cần cải thiện & Đề xuất</span>
                                </div>
                                {aiFeedback.improvements && aiFeedback.improvements.length > 0 ? (
                                  <ul className="space-y-1 pl-1">
                                    {aiFeedback.improvements.map((imp, idx) => (
                                      <li key={idx} className="flex items-start gap-1.5 text-[11px] text-stone-700 font-semibold">
                                        <span className="text-amber-500 text-xs shrink-0">•</span>
                                        <span>{imp}</span>
                                      </li>
                                    ))}
                                  </ul>
                                ) : (
                                  <p className="text-[11px] text-stone-400 italic">Không có đề xuất thêm.</p>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      )}

                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-black uppercase tracking-wider text-stone-600 flex items-center gap-1.5">
                            💻 Mã nguồn đã nộp
                          </span>
                          <button
                            onClick={() => {
                              const codeToCopy = cleanSub.code || cleanSub.result?.code || '';
                              if (codeToCopy) {
                                navigator.clipboard.writeText(codeToCopy);
                                setCopiedCode(true);
                                setTimeout(() => setCopiedCode(false), 2000);
                              }
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-stone-250 hover:bg-stone-100 text-stone-700 text-xs font-extrabold cursor-pointer transition-all shadow-2xs active:scale-95"
                            title="Sao chép mã nguồn"
                          >
                            {copiedCode ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                                <span className="text-emerald-700 font-black">Đã sao chép!</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5 text-stone-500" />
                                <span>Copy code</span>
                              </>
                            )}
                          </button>
                        </div>
                        <div className="relative rounded-2xl overflow-hidden border border-stone-250 bg-stone-100/90 shadow-2xs">
                          <pre className="p-4 bg-stone-100/90 text-stone-800 font-mono text-[11.5px] overflow-x-auto whitespace-pre font-normal leading-relaxed max-h-80 scrollbar-thin">
                            {cleanSub.code || cleanSub.result?.code}
                          </pre>
                        </div>
                      </div>
                    </div>
                  );
                })()
              ) : (
                <div className="space-y-2.5">
                  {historySubmissions.map((sub: any, idx: number) => {
                    const verdict = sub.result?.verdict || sub.verdict || 'ACCEPTED';
                    const isPassed = verdict === 'ACCEPTED';
                    const execTime = sub.result?.executionTime ?? sub.executionTime ?? 0;
                    const memUsed = sub.result?.memoryUsed ?? sub.memoryUsed ?? 0;

                    return (
                      <div
                        key={sub.id || idx}
                        onClick={() => setSelectedHistorySub(sub)}
                        className="p-3.5 rounded-2xl border border-stone-200 hover:border-orange-400 bg-white hover:bg-stone-50/50 transition-all flex items-center justify-between cursor-pointer shadow-2xs group"
                      >
                        <div className="flex items-center gap-3">
                          <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${isPassed ? 'bg-emerald-500' : 'bg-red-500'}`} />
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2">
                              <span className={`text-xs font-black uppercase ${isPassed ? 'text-emerald-700' : 'text-red-600'}`}>
                                {verdict}
                              </span>
                              <span className="text-[11px] font-mono text-stone-400">
                                {new Date(sub.submittedAt || sub.createdAt).toLocaleString('vi-VN')}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 text-[10.5px] text-stone-500 font-mono font-semibold">
                              <span>Thời gian: {execTime}ms</span>
                              <span>•</span>
                              <span>Bộ nhớ: {memUsed}KB</span>
                              <span>•</span>
                              <span className="uppercase text-orange-600 font-bold">{sub.language || 'cpp'}</span>
                            </div>
                          </div>
                        </div>

                        <span className="text-xs font-bold text-stone-400 group-hover:text-orange-600 transition-colors">
                          Chi tiết →
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="px-6 py-3 border-t border-stone-200 bg-stone-50 flex justify-end shrink-0">
              <button
                onClick={() => setHistoryModalOpen(false)}
                className="px-4 py-1.5 bg-white border border-stone-250 hover:bg-stone-100 text-stone-700 font-extrabold text-xs rounded-xl cursor-pointer transition-all shadow-2xs"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default RoadmapPage;
