import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  CHAPTER_LABELS,
  getDocLabel,
  getDocOrder,
  getDocStarter,
  getTemplateById,
} from '../data/campusTemplates';
import type {
  ChapterKey,
  ChapterStatus,
  CitationStyle,
  CoverLogoPosition,
  CustomTemplateDoc,
  DocType,
  ReferenceMode,
  Thesis,
  ThesisChapter,
  ThesisDiagram,
  ThesisReference,
} from '../types/thesis';
import { countWords } from '../utils/citationFormatter';
import { deleteTemplateDocx } from '../utils/templateDocxStore';

function generateSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function useThesisWorkspace() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [theses, setTheses] = useState<Thesis[]>([]);
  const [customTemplates, setCustomTemplates] = useState<CustomTemplateDoc[]>([]);
  const [activeThesisId, setActiveThesisId] = useState<string | null>(null);
  const [chapters, setChapters] = useState<Record<string, ThesisChapter>>({});
  const [references, setReferences] = useState<ThesisReference[]>([]);
  const [diagrams, setDiagrams] = useState<ThesisDiagram[]>([]);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);

  const saveTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const chaptersRef = useRef<Record<string, ThesisChapter>>({});
  const thesesRef = useRef<Thesis[]>([]);
  const pendingCreateIdRef = useRef<string | null>(null);

  useEffect(() => {
    chaptersRef.current = chapters;
  }, [chapters]);

  useEffect(() => {
    thesesRef.current = theses;
  }, [theses]);

  useEffect(() => {
    return () => {
      Object.values(saveTimersRef.current).forEach(clearTimeout);
    };
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setTheses([]);
        setCustomTemplates([]);
        setActiveThesisId(null);
        setChapters({});
        setReferences([]);
        setDiagrams([]);
      }
    });
    return unsub;
  }, []);

  // Ensure user private profile exists once authenticated
  useEffect(() => {
    if (!authReady || !user) return;
    const profileRef = doc(db, 'users', user.uid, 'private', 'profile');
    void (async () => {
      try {
        const snap = await getDoc(profileRef);
        if (!snap.exists()) {
          await setDoc(profileRef, {
            uid: user.uid,
            displayName: user.displayName || 'Mahasiswa SkripsiKu',
            email: user.email || '',
            university: '',
            faculty: '',
            program: '',
            nim: '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        console.warn('Profile sync notice:', err);
      }
    })();
  }, [authReady, user]);

  // Listen to user's custom uploaded templates
  useEffect(() => {
    if (!authReady || !user) return;
    const path = `users/${user.uid}/customTemplates`;
    const q = query(collection(db, path), where('ownerId', '==', user.uid), limit(30));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setCustomTemplates(snap.docs.map((d) => d.data() as CustomTemplateDoc));
      },
      (err) => {
        console.error('Custom templates listener warning:', err);
        setWorkspaceError('Gagal memuat template kustom kampus. Pastikan koneksi dan akun aktif.');
      }
    );
    return unsub;
  }, [authReady, user]);

  // Listen to user's theses/makalah list
  useEffect(() => {
    if (!authReady || !user) return;
    setLoadingWorkspace(true);
    const q = query(collection(db, 'theses'), where('ownerId', '==', user.uid), limit(20));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: Thesis[] = snap.docs.map((d) => d.data() as Thesis);
        setTheses(list);
        setActiveThesisId((prev) => {
          if (prev && list.some((t) => t.id === prev)) return prev;
          const nonPending = list.find((t) => t.id !== pendingCreateIdRef.current);
          return nonPending?.id ?? null;
        });
        setLoadingWorkspace(false);
      },
      (err) => {
        setLoadingWorkspace(false);
        console.error('Theses listener warning:', err);
        setWorkspaceError('Gagal memuat daftar naskah dari Cloud Firestore.');
      }
    );
    return unsub;
  }, [authReady, user]);

  // Listen to active thesis subcollections (chapters, references, diagrams) with automatic retry
  useEffect(() => {
    if (!authReady || !user || !activeThesisId) {
      setChapters({});
      setReferences([]);
      setDiagrams([]);
      return;
    }

    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let retryCount = 0;
    let unsubChapters: (() => void) | null = null;
    let unsubRefs: (() => void) | null = null;
    let unsubDiagrams: (() => void) | null = null;

    const chaptersPath = `theses/${activeThesisId}/chapters`;
    const refsPath = `theses/${activeThesisId}/references`;
    const diagramsPath = `theses/${activeThesisId}/diagrams`;

    const chaptersQuery = query(
      collection(db, chaptersPath),
      where('ownerId', '==', user.uid),
      limit(10)
    );

    const attachChaptersListener = () => {
      if (cancelled) return;
      if (unsubChapters) unsubChapters();
      unsubChapters = onSnapshot(
        chaptersQuery,
        (snap) => {
          if (cancelled) return;
          const map: Record<string, ThesisChapter> = {};
          for (const d of snap.docs) {
            const data = d.data() as ThesisChapter;
            map[data.chapterKey] = data;
          }
          if (snap.docs.length > 0 || !snap.metadata.fromCache) {
            setChapters((prev) => {
              if (snap.docs.length === 0 && Object.keys(prev).length > 0 && pendingCreateIdRef.current === activeThesisId) {
                return prev;
              }
              return map;
            });
          }
          setWorkspaceError((prev) =>
            prev === 'Gagal menyinkronkan isi bab naskah.' ? null : prev
          );
        },
        async (err) => {
          if (cancelled) return;
          console.warn('Chapters listener notice:', err);
          if (retryCount < 2) {
            retryCount += 1;
            retryTimer = setTimeout(async () => {
              if (cancelled) return;
              try {
                const snap = await getDocs(chaptersQuery);
                if (!cancelled && snap.docs.length > 0) {
                  const map: Record<string, ThesisChapter> = {};
                  for (const d of snap.docs) {
                    const data = d.data() as ThesisChapter;
                    map[data.chapterKey] = data;
                  }
                  setChapters(map);
                  setWorkspaceError(null);
                }
              } catch {
                // Retry listener below
              }
              attachChaptersListener();
            }, 700 * retryCount);
            return;
          }
          setWorkspaceError('Gagal menyinkronkan isi bab naskah.');
        }
      );
    };

    attachChaptersListener();

    unsubRefs = onSnapshot(
      query(collection(db, refsPath), where('ownerId', '==', user.uid), limit(100)),
      (snap) => {
        if (cancelled) return;
        setReferences(snap.docs.map((d) => d.data() as ThesisReference));
      },
      (err) => {
        console.warn('References listener warning:', err);
      }
    );

    unsubDiagrams = onSnapshot(
      query(collection(db, diagramsPath), where('ownerId', '==', user.uid), limit(30)),
      (snap) => {
        if (cancelled) return;
        setDiagrams(snap.docs.map((d) => d.data() as ThesisDiagram));
      },
      (err) => {
        console.warn('Diagrams listener warning:', err);
      }
    );

    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (unsubChapters) unsubChapters();
      if (unsubRefs) unsubRefs();
      if (unsubDiagrams) unsubDiagrams();
    };
  }, [authReady, user, activeThesisId]);

  const saveCustomTemplate = useCallback(
    async (input: {
      name: string;
      shortName: string;
      city?: string;
      citationStyle: CitationStyle;
      referenceMode: ReferenceMode;
      fontFamily: string;
      fontSizePt: number;
      lineSpacing: number;
      marginTop: number;
      marginLeft: number;
      marginBottom: number;
      marginRight: number;
      paperSize: 'A4' | 'Letter';
      columnCount?: 1 | 2;
      highlightsText?: string;
      sectionGuide?: string;
      sourceFileName?: string;
    }) => {
      if (!user) throw new Error('Silakan masuk dengan Google terlebih dahulu.');
      const tplId = generateSafeId('tpl').slice(0, 64);
      const path = `users/${user.uid}/customTemplates/${tplId}`;
      try {
        await setDoc(doc(db, path), {
          id: tplId,
          ownerId: user.uid,
          name: input.name.trim().slice(0, 160),
          shortName: input.shortName.trim().slice(0, 40),
          city: (input.city || 'Kampus Sendiri').trim().slice(0, 80),
          citationStyle: input.citationStyle,
          referenceMode: input.referenceMode,
          fontFamily: (input.fontFamily || 'Times New Roman').trim().slice(0, 80),
          fontSizePt: Math.min(24, Math.max(8, Math.round(input.fontSizePt || 12))),
          lineSpacing: Math.min(3, Math.max(1, Number(input.lineSpacing || 1.5))),
          marginTop: Math.min(10, Math.max(0.5, Number(input.marginTop || 3))),
          marginLeft: Math.min(10, Math.max(0.5, Number(input.marginLeft || 4))),
          marginBottom: Math.min(10, Math.max(0.5, Number(input.marginBottom || 3))),
          marginRight: Math.min(10, Math.max(0.5, Number(input.marginRight || 3))),
          paperSize: input.paperSize === 'Letter' ? 'Letter' : 'A4',
          columnCount: input.columnCount === 2 ? 2 : 1,
          highlightsText: (input.highlightsText || '').trim().slice(0, 2000),
          sectionGuide: (input.sectionGuide || '').trim().slice(0, 4000),
          sourceFileName: (input.sourceFileName || '').trim().slice(0, 160),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return tplId;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [user]
  );

  const deleteCustomTemplate = useCallback(
    async (templateId: string) => {
      if (!user) return;
      const path = `users/${user.uid}/customTemplates/${templateId}`;
      try {
        await deleteDoc(doc(db, path));
        void deleteTemplateDocx(templateId);
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user]
  );

  const createThesis = useCallback(
    async (input: {
      docType: DocType;
      referenceMode: ReferenceMode;
      title: string;
      subtitle?: string;
      authorName: string;
      nim?: string;
      university?: string;
      faculty?: string;
      department?: string;
      advisor1?: string;
      advisor2?: string;
      year?: string;
      templateId: string;
      citationStyle: CitationStyle;
      abstractKeywords?: string;
      coverLogoDataUrl?: string;
      coverLogoSizePx?: number;
      coverLogoPosition?: CoverLogoPosition;
      paperSize?: 'A4' | 'Letter';
      marginTop?: number;
      marginLeft?: number;
      marginBottom?: number;
      marginRight?: number;
      prefilledSections?: Partial<Record<ChapterKey, string>>;
      prefilledFootnotes?: Partial<Record<ChapterKey, string>>;
      initialReferences?: Array<
        Omit<ThesisReference, 'id' | 'thesisId' | 'ownerId' | 'createdAt' | 'updatedAt'>
      >;
    }) => {
      if (!user) throw new Error('Silakan masuk dengan Google terlebih dahulu.');
      const thesisId = generateSafeId('thesis');
      const template = getTemplateById(input.templateId, customTemplates);
      const isMakalah = input.docType === 'makalah';
      const defaultTop = isMakalah ? 4 : template.marginsCm.top;
      const defaultLeft = isMakalah ? 3 : template.marginsCm.left;
      const defaultBottom = isMakalah ? 3 : template.marginsCm.bottom;
      const defaultRight = isMakalah ? 3 : template.marginsCm.right;
      const clampMargin = (val: number | undefined, fallback: number) =>
        Math.min(10, Math.max(0.5, Number(val ?? fallback)));

      const thesisDoc: Record<string, unknown> = {
        id: thesisId,
        ownerId: user.uid,
        docType: input.docType,
        referenceMode: input.referenceMode,
        title: input.title.trim().slice(0, 350),
        subtitle: (input.subtitle || '').trim().slice(0, 350),
        authorName: input.authorName.trim().slice(0, 120),
        nim: (input.nim || '').trim().slice(0, 40),
        university: (input.university || template.name).trim().slice(0, 160),
        faculty: (input.faculty || '').trim().slice(0, 160),
        department: (input.department || '').trim().slice(0, 160),
        advisor1: (input.advisor1 || '').trim().slice(0, 160),
        advisor2: (input.advisor2 || '').trim().slice(0, 160),
        year: (input.year || String(new Date().getFullYear())).trim().slice(0, 10),
        templateId: template.id,
        citationStyle: input.citationStyle,
        abstractKeywords: (input.abstractKeywords || '').trim().slice(0, 300),
        paperSize: (input.paperSize || (isMakalah ? 'A4' : template.paperSize)) === 'Letter' ? 'Letter' : 'A4',
        marginTop: clampMargin(input.marginTop, defaultTop),
        marginLeft: clampMargin(input.marginLeft, defaultLeft),
        marginBottom: clampMargin(input.marginBottom, defaultBottom),
        marginRight: clampMargin(input.marginRight, defaultRight),
        ...(input.coverLogoDataUrl && input.coverLogoDataUrl.length <= 220000
          ? {
              coverLogoDataUrl: input.coverLogoDataUrl,
              coverLogoSizePx: Math.min(200, Math.max(40, Math.round(input.coverLogoSizePx || 96))),
              coverLogoPosition:
                input.coverLogoPosition === 'below_title' || input.coverLogoPosition === 'below_author'
                  ? input.coverLogoPosition
                  : 'above_title',
            }
          : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      pendingCreateIdRef.current = thesisId;
      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'theses', thesisId), thesisDoc);

        const localChaptersMap: Record<string, ThesisChapter> = {};
        const order = getDocOrder(input.docType);
        for (const key of order) {
          const prefilled = input.prefilledSections?.[key];
          let defaultStarter = getDocStarter(input.docType, key, template);
          if (input.docType === 'makalah' && key === 'kata_pengantar') {
            defaultStarter = defaultStarter.replace('"..."', `"${input.title.trim()}"`);
          }
          const starter =
            typeof prefilled === 'string' && prefilled.trim()
              ? prefilled.trim().slice(0, 200000)
              : defaultStarter;
          const titleLabel = getDocLabel(input.docType, key);
          const fnText = (input.prefilledFootnotes?.[key] || '').trim().slice(0, 25000);
          const words = countWords(starter);

          localChaptersMap[key] = {
            chapterKey: key,
            thesisId,
            ownerId: user.uid,
            title: titleLabel,
            content: starter,
            footnotesText: fnText,
            wordCount: words,
            status: 'draft',
            notes: '',
          };

          batch.set(doc(db, 'theses', thesisId, 'chapters', key), {
            chapterKey: key,
            thesisId,
            ownerId: user.uid,
            title: titleLabel,
            content: starter,
            footnotesText: fnText,
            wordCount: words,
            status: 'draft',
            notes: '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        const localRefsList: ThesisReference[] = [];
        if (input.initialReferences?.length) {
          for (const refItem of input.initialReferences.slice(0, 15)) {
            const refId = generateSafeId('ref');
            const cleanYear =
              (refItem.year || '2024').trim().slice(0, 10).length >= 2
                ? (refItem.year || '2024').trim().slice(0, 10)
                : '2024';
            const cleanRef: ThesisReference = {
              id: refId,
              thesisId,
              ownerId: user.uid,
              title: (refItem.title || 'Artikel Ilmiah').trim().slice(0, 400),
              authors: (refItem.authors || 'Peneliti Indonesia').trim().slice(0, 400),
              year: cleanYear,
              journal: (refItem.journal || '').trim().slice(0, 250),
              volume: (refItem.volume || '').trim().slice(0, 40),
              issue: (refItem.issue || '').trim().slice(0, 40),
              pages: (refItem.pages || '').trim().slice(0, 40),
              doi: (refItem.doi || '').trim().slice(0, 160),
              url: (refItem.url || '').trim().slice(0, 500),
              publisherCity: (refItem.publisherCity || '').trim().slice(0, 100),
              directQuote: (refItem.directQuote || '').trim().slice(0, 1500),
              sintaRank: (refItem.sintaRank || '').trim().slice(0, 32),
              sourceType: refItem.sourceType || 'journal',
              auditStatus: refItem.auditStatus || 'valid',
              auditNotes: (refItem.auditNotes || '').trim().slice(0, 600),
            };
            localRefsList.push(cleanRef);
            batch.set(doc(db, 'theses', thesisId, 'references', refId), {
              ...cleanRef,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        }

        await batch.commit();
        pendingCreateIdRef.current = null;
        setChapters(localChaptersMap);
        setReferences(localRefsList);
        setWorkspaceError(null);
        setActiveThesisId(thesisId);
        return thesisId;
      } catch (err) {
        pendingCreateIdRef.current = null;
        handleFirestoreError(err, OperationType.CREATE, `theses/${thesisId}`);
      }
    },
    [user, customTemplates]
  );

  const updateThesisMetadata = useCallback(
    async (
      thesisId: string,
      updates: Partial<
        Pick<
          Thesis,
          | 'docType'
          | 'referenceMode'
          | 'title'
          | 'subtitle'
          | 'authorName'
          | 'nim'
          | 'university'
          | 'faculty'
          | 'department'
          | 'advisor1'
          | 'advisor2'
          | 'year'
          | 'abstractKeywords'
          | 'coverLogoDataUrl'
          | 'coverLogoSizePx'
          | 'coverLogoPosition'
          | 'paperSize'
          | 'marginTop'
          | 'marginLeft'
          | 'marginBottom'
          | 'marginRight'
        >
      >
    ) => {
      if (!user) return;
      const path = `theses/${thesisId}`;
      try {
        setSaveState('saving');
        const sanitizedUpdates: Record<string, unknown> = { ...updates };
        if (typeof sanitizedUpdates.coverLogoDataUrl === 'string') {
          if (sanitizedUpdates.coverLogoDataUrl.length > 220000) {
            delete sanitizedUpdates.coverLogoDataUrl;
          }
        }
        if (sanitizedUpdates.coverLogoSizePx !== undefined) {
          sanitizedUpdates.coverLogoSizePx = Math.min(
            200,
            Math.max(40, Math.round(Number(sanitizedUpdates.coverLogoSizePx) || 96))
          );
        }
        for (const mKey of ['marginTop', 'marginLeft', 'marginBottom', 'marginRight'] as const) {
          if (sanitizedUpdates[mKey] !== undefined) {
            sanitizedUpdates[mKey] = Math.min(10, Math.max(0.5, Number(sanitizedUpdates[mKey])));
          }
        }
        await updateDoc(doc(db, path), {
          ...sanitizedUpdates,
          updatedAt: serverTimestamp(),
        });
        if (updates.docType === 'skripsi') {
          const bab4Ref = doc(db, 'theses', thesisId, 'chapters', 'bab4');
          const bab4Snap = await getDoc(bab4Ref);
          if (!bab4Snap.exists()) {
            await setDoc(bab4Ref, {
              chapterKey: 'bab4',
              thesisId,
              ownerId: user.uid,
              title: CHAPTER_LABELS.bab4,
              content: '',
              footnotesText: '',
              wordCount: 0,
              status: 'draft',
              notes: '',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        }
        setSaveState('saved');
      } catch (err) {
        setSaveState('error');
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user]
  );

  const updateThesisTemplate = useCallback(
    async (
      thesisId: string,
      templateId: string,
      citationStyle: CitationStyle,
      referenceMode?: ReferenceMode,
      marginOverrides?: {
        paperSize?: 'A4' | 'Letter';
        marginTop?: number;
        marginLeft?: number;
        marginBottom?: number;
        marginRight?: number;
      }
    ) => {
      if (!user) return;
      const path = `theses/${thesisId}`;
      try {
        setSaveState('saving');
        const payload: Record<string, unknown> = {
          templateId,
          citationStyle,
          updatedAt: serverTimestamp(),
        };
        if (referenceMode) {
          payload.referenceMode = referenceMode;
        }
        if (marginOverrides) {
          if (marginOverrides.paperSize) {
            payload.paperSize = marginOverrides.paperSize === 'Letter' ? 'Letter' : 'A4';
          }
          for (const mKey of ['marginTop', 'marginLeft', 'marginBottom', 'marginRight'] as const) {
            if (marginOverrides[mKey] !== undefined) {
              payload[mKey] = Math.min(10, Math.max(0.5, Number(marginOverrides[mKey])));
            }
          }
        }
        await updateDoc(doc(db, path), payload);
        setSaveState('saved');
      } catch (err) {
        setSaveState('error');
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user]
  );

  // Debounced chapter save (>= 1.2s) to protect Firestore write quota
  const saveChapterContent = useCallback(
    (
      thesisId: string,
      chapterKey: ChapterKey,
      content: string,
      notes?: string,
      footnotesText?: string
    ) => {
      if (!user) return;
      const timerKey = `${thesisId}_${chapterKey}`;
      if (saveTimersRef.current[timerKey]) {
        clearTimeout(saveTimersRef.current[timerKey]);
      }

      // Optimistic local state update
      setChapters((prev) => {
        const existing = prev[chapterKey];
        const fallbackTitle = CHAPTER_LABELS[chapterKey] || chapterKey;
        return {
          ...prev,
          [chapterKey]: {
            chapterKey,
            thesisId,
            ownerId: user.uid,
            title: existing?.title || fallbackTitle,
            status: existing?.status || 'draft',
            content,
            notes: notes !== undefined ? notes : existing?.notes || '',
            footnotesText: footnotesText !== undefined ? footnotesText : existing?.footnotesText || '',
            wordCount: countWords(content),
          },
        };
      });
      setSaveState('saving');

      saveTimersRef.current[timerKey] = setTimeout(async () => {
        const path = `theses/${thesisId}/chapters/${chapterKey}`;
        const trimmedContent = content.slice(0, 200000);
        const words = countWords(trimmedContent);
        try {
          const docExists = Boolean(chaptersRef.current[chapterKey]?.createdAt);
          if (!docExists) {
            const snap = await getDoc(doc(db, path));
            if (!snap.exists()) {
              const targetThesis = thesesRef.current.find((t) => t.id === thesisId);
              const titleLabel = getDocLabel(targetThesis?.docType, chapterKey);
              await setDoc(doc(db, path), {
                chapterKey,
                thesisId,
                ownerId: user.uid,
                title: titleLabel,
                content: trimmedContent,
                footnotesText: (footnotesText ?? '').slice(0, 25000),
                wordCount: words,
                status: 'draft',
                notes: (notes ?? '').slice(0, 2000),
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              setSaveState('saved');
              setWorkspaceError(null);
              return;
            }
          }

          const payload: Record<string, unknown> = {
            content: trimmedContent,
            wordCount: words,
            updatedAt: serverTimestamp(),
          };
          if (notes !== undefined) {
            payload.notes = notes.slice(0, 2000);
          }
          if (footnotesText !== undefined) {
            payload.footnotesText = footnotesText.slice(0, 25000);
          }
          await updateDoc(doc(db, path), payload);
          setSaveState('saved');
          setWorkspaceError(null);
        } catch (err) {
          setSaveState('error');
          setWorkspaceError('Gagal menyimpan perubahan bab. Pastikan koneksi internet stabil.');
          console.error('Chapter save error:', err);
        }
      }, 1200);
    },
    [user]
  );

  const updateChapterStatus = useCallback(
    async (thesisId: string, chapterKey: ChapterKey, status: ChapterStatus) => {
      if (!user) return;
      const path = `theses/${thesisId}/chapters/${chapterKey}`;
      try {
        setSaveState('saving');
        await updateDoc(doc(db, path), {
          status,
          updatedAt: serverTimestamp(),
        });
        setSaveState('saved');
      } catch (err) {
        setSaveState('error');
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user]
  );

  const addReference = useCallback(
    async (
      thesisId: string,
      refData: Omit<ThesisReference, 'id' | 'thesisId' | 'ownerId' | 'createdAt' | 'updatedAt'>
    ) => {
      if (!user) return;
      const refId = generateSafeId('ref');
      const path = `theses/${thesisId}/references/${refId}`;
      try {
        await setDoc(doc(db, path), {
          id: refId,
          thesisId,
          ownerId: user.uid,
          title: refData.title.trim().slice(0, 400),
          authors: refData.authors.trim().slice(0, 400),
          year: refData.year.trim().slice(0, 10),
          journal: (refData.journal || '').trim().slice(0, 250),
          volume: (refData.volume || '').trim().slice(0, 40),
          issue: (refData.issue || '').trim().slice(0, 40),
          pages: (refData.pages || '').trim().slice(0, 40),
          doi: (refData.doi || '').trim().slice(0, 160),
          url: (refData.url || '').trim().slice(0, 500),
          publisherCity: (refData.publisherCity || '').trim().slice(0, 100),
          directQuote: (refData.directQuote || '').trim().slice(0, 1500),
          sintaRank: (refData.sintaRank || '').trim().slice(0, 32),
          sourceType: refData.sourceType,
          auditStatus: refData.auditStatus || 'unchecked',
          auditNotes: (refData.auditNotes || '').trim().slice(0, 600),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return refId;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [user]
  );

  const updateReferenceAudit = useCallback(
    async (
      thesisId: string,
      refId: string,
      auditStatus: ThesisReference['auditStatus'],
      auditNotes: string
    ) => {
      if (!user) return;
      const path = `theses/${thesisId}/references/${refId}`;
      try {
        await updateDoc(doc(db, path), {
          auditStatus,
          auditNotes: auditNotes.slice(0, 600),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user]
  );

  const updateReferenceFields = useCallback(
    async (
      thesisId: string,
      refId: string,
      fields: Partial<
        Pick<
          ThesisReference,
          | 'title'
          | 'authors'
          | 'year'
          | 'journal'
          | 'volume'
          | 'issue'
          | 'pages'
          | 'doi'
          | 'url'
          | 'publisherCity'
          | 'directQuote'
          | 'sintaRank'
          | 'sourceType'
        >
      >
    ) => {
      if (!user) return;
      const path = `theses/${thesisId}/references/${refId}`;
      try {
        await updateDoc(doc(db, path), {
          ...fields,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user]
  );

  const deleteReference = useCallback(
    async (thesisId: string, refId: string) => {
      if (!user) return;
      const path = `theses/${thesisId}/references/${refId}`;
      try {
        await deleteDoc(doc(db, path));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user]
  );

  const saveDiagram = useCallback(
    async (thesisId: string, input: { id?: string; title: string; diagramType: string; svgMarkup: string }) => {
      if (!user) return;
      const diagramId = input.id || generateSafeId('diag');
      const path = `theses/${thesisId}/diagrams/${diagramId}`;
      try {
        if (input.id) {
          await updateDoc(doc(db, path), {
            title: input.title.trim().slice(0, 200),
            diagramType: input.diagramType.trim().slice(0, 64),
            svgMarkup: input.svgMarkup.slice(0, 150000),
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, path), {
            id: diagramId,
            thesisId,
            ownerId: user.uid,
            title: input.title.trim().slice(0, 200),
            diagramType: input.diagramType.trim().slice(0, 64),
            svgMarkup: input.svgMarkup.slice(0, 150000),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        return diagramId;
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    },
    [user]
  );

  const deleteDiagram = useCallback(
    async (thesisId: string, diagramId: string) => {
      if (!user) return;
      const path = `theses/${thesisId}/diagrams/${diagramId}`;
      try {
        await deleteDoc(doc(db, path));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user]
  );

  const deleteThesis = useCallback(
    async (thesisId: string) => {
      if (!user) return;
      for (const [k, timer] of Object.entries(saveTimersRef.current)) {
        if (k.startsWith(`${thesisId}_`)) {
          clearTimeout(timer);
          delete saveTimersRef.current[k];
        }
      }
      try {
        const subPaths = ['chapters', 'references', 'diagrams'];
        for (const sub of subPaths) {
          const snap = await getDocs(
            query(collection(db, 'theses', thesisId, sub), where('ownerId', '==', user.uid), limit(100))
          );
          for (const d of snap.docs) {
            await deleteDoc(d.ref);
          }
        }
        await deleteDoc(doc(db, 'theses', thesisId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `theses/${thesisId}`);
      }
    },
    [user]
  );

  const applyAutoMakalahDraft = useCallback(
    async (
      thesisId: string,
      input: {
        docType?: DocType;
        abstractKeywords?: string;
        sections: Partial<Record<ChapterKey, string>>;
        footnotesBySection?: Partial<Record<ChapterKey, string>>;
        newReferences?: Array<
          Omit<ThesisReference, 'id' | 'thesisId' | 'ownerId' | 'createdAt' | 'updatedAt'>
        >;
      }
    ) => {
      if (!user) return;
      setSaveState('saving');
      try {
        const targetDocType: DocType =
          input.docType || thesesRef.current.find((t) => t.id === thesisId)?.docType || 'makalah';
        const order = getDocOrder(targetDocType);
        const nextChapters: Record<string, ThesisChapter> = { ...chaptersRef.current };

        for (const key of order) {
          const text = (input.sections[key] || '').trim().slice(0, 200000);
          if (!text) continue;
          const fnText = (input.footnotesBySection?.[key] || '').trim().slice(0, 25000);
          const words = countWords(text);
          const chPath = `theses/${thesisId}/chapters/${key}`;
          const existingSnap = await getDoc(doc(db, chPath));
          if (existingSnap.exists()) {
            await updateDoc(doc(db, chPath), {
              content: text,
              footnotesText: fnText,
              wordCount: words,
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(doc(db, chPath), {
              chapterKey: key,
              thesisId,
              ownerId: user.uid,
              title: getDocLabel(targetDocType, key),
              content: text,
              footnotesText: fnText,
              wordCount: words,
              status: 'draft',
              notes: '',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          nextChapters[key] = {
            ...(nextChapters[key] || {}),
            chapterKey: key,
            thesisId,
            ownerId: user.uid,
            title: nextChapters[key]?.title || getDocLabel(targetDocType, key),
            content: text,
            footnotesText: fnText,
            wordCount: words,
            status: nextChapters[key]?.status || 'draft',
          };
        }

        if (input.abstractKeywords?.trim()) {
          await updateDoc(doc(db, 'theses', thesisId), {
            abstractKeywords: input.abstractKeywords.trim().slice(0, 300),
            updatedAt: serverTimestamp(),
          });
        }

        if (input.newReferences?.length) {
          for (const refItem of input.newReferences.slice(0, 12)) {
            const refId = generateSafeId('ref');
            const cleanYear =
              (refItem.year || '2024').trim().slice(0, 10).length >= 2
                ? (refItem.year || '2024').trim().slice(0, 10)
                : '2024';
            await setDoc(doc(db, 'theses', thesisId, 'references', refId), {
              id: refId,
              thesisId,
              ownerId: user.uid,
              title: (refItem.title || 'Artikel Ilmiah').trim().slice(0, 400),
              authors: (refItem.authors || 'Peneliti Indonesia').trim().slice(0, 400),
              year: cleanYear,
              journal: (refItem.journal || '').trim().slice(0, 250),
              volume: (refItem.volume || '').trim().slice(0, 40),
              issue: (refItem.issue || '').trim().slice(0, 40),
              pages: (refItem.pages || '').trim().slice(0, 40),
              doi: (refItem.doi || '').trim().slice(0, 160),
              url: (refItem.url || '').trim().slice(0, 500),
              publisherCity: (refItem.publisherCity || '').trim().slice(0, 100),
              directQuote: (refItem.directQuote || '').trim().slice(0, 1500),
              sintaRank: (refItem.sintaRank || '').trim().slice(0, 32),
              sourceType: refItem.sourceType || 'journal',
              auditStatus: refItem.auditStatus || 'valid',
              auditNotes: (refItem.auditNotes || '').trim().slice(0, 600),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        }

        setChapters(nextChapters);
        setWorkspaceError(null);
        setSaveState('saved');
      } catch (err) {
        setSaveState('error');
        handleFirestoreError(err, OperationType.WRITE, `theses/${thesisId}`);
      }
    },
    [user]
  );

  const activeThesis = theses.find((t) => t.id === activeThesisId) ?? null;

  return {
    user,
    authReady,
    theses,
    customTemplates,
    activeThesis,
    activeThesisId,
    setActiveThesisId,
    chapters,
    references,
    diagrams,
    loadingWorkspace,
    saveState,
    workspaceError,
    saveCustomTemplate,
    deleteCustomTemplate,
    createThesis,
    applyAutoMakalahDraft,
    updateThesisMetadata,
    updateThesisTemplate,
    saveChapterContent,
    updateChapterStatus,
    addReference,
    updateReferenceAudit,
    updateReferenceFields,
    deleteReference,
    saveDiagram,
    deleteDiagram,
    deleteThesis,
  };
}
