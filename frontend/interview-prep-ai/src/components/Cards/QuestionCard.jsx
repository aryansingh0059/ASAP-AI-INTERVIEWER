import React, { useEffect, useId, useRef, useState } from 'react'
import {
    LuChevronDown,
    LuEye,
    LuEyeOff,
    LuMessageSquarePlus,
    LuPin,
    LuPinOff,
    LuQuote,
    LuSparkles,
} from 'react-icons/lu'
import AIResponsePreview from '../../pages/InterviewPrep/components/AIResponsePreview';

const QuestionCard = ({
    question,
    answer,
    onLearnMore,
    isPinned,
    onTogglePin,
    isResumeMode = false,
    category = "",
    difficulty = "",
    resumeSection = "",
    evidence = "",
    isResumeGrounded = false,
    explanation = "",
    followUpQuestions = [],
    note = "",
    onSaveNote = null,
    defaultShowAnswer = true,
}) => {
    const [isExpanded, setIsExpanded] = useState(false);
    const [showAnswer, setShowAnswer] = useState(defaultShowAnswer);
    const [showNoteEditor, setShowNoteEditor] = useState(false);
    const [noteDraft, setNoteDraft] = useState(note || "");
    const [isSavingNote, setIsSavingNote] = useState(false);
    const [height, setHeight] = useState(0);
    const contentRef = useRef(null);
    const noteInputId = useId();

    useEffect(() => {
        setShowAnswer(defaultShowAnswer);
    }, [defaultShowAnswer]);

    useEffect(() => {
        setNoteDraft(note || "");
    }, [note]);

    useEffect(() => {
        if (!isExpanded || !contentRef.current) {
            setHeight(0);
            return;
        }
        const updateHeight = () => {
            if (contentRef.current) {
                setHeight(contentRef.current.scrollHeight + 24);
            }
        };
        updateHeight();

        if (typeof ResizeObserver !== "undefined") {
            const observer = new ResizeObserver(updateHeight);
            observer.observe(contentRef.current);
            return () => observer.disconnect();
        }
    }, [isExpanded, showAnswer, showNoteEditor, noteDraft, answer, explanation, evidence]);

    const toggleExpand = () => setIsExpanded((prev) => !prev);

    const handleNoteSubmit = async (e) => {
        e.preventDefault();
        if (typeof onSaveNote !== "function") return;
        try {
            setIsSavingNote(true);
            await onSaveNote(noteDraft);
            setShowNoteEditor(false);
        } finally {
            setIsSavingNote(false);
        }
    };

    return (
        <div className={`neu-elevated rounded-2xl mb-3 overflow-hidden border transition-all duration-200 ${
            isExpanded
                ? 'border-[#C8BEB0]'
                : 'border-[#D8D6D0]'
        } ${isPinned ? 'ring-1 ring-[#1C1C1C]/20' : ''}`}>

            {/* Question row */}
            <div className='flex items-start justify-between gap-3 px-5 py-4'>
                <button
                    type='button'
                    onClick={toggleExpand}
                    aria-expanded={isExpanded}
                    className='flex items-start gap-3 flex-1 min-w-0 text-left cursor-pointer rounded-lg'
                >
                    {/* Q badge */}
                    <span className={`shrink-0 w-7 h-7 rounded-lg flex items-center justify-center text-[11px] font-bold mt-0.5 transition-colors duration-150 border ${
                        isExpanded ? 'bg-[#111111] text-[#FDFCF9] border-[#111111]' : 'neu-inset text-[#363636] border-[#D8D6D0]'
                    }`}>
                        Q
                    </span>
                    <div className='flex-1 min-w-0'>
                        <h3 className='text-sm font-semibold text-[#1C1C1C] leading-relaxed'>
                            {question}
                        </h3>
                        {isResumeMode && (
                            <div className='flex flex-wrap items-center gap-1.5 mt-2'>
                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                    isResumeGrounded
                                        ? 'bg-[#1C1C1C] text-[#FDFCF9] border-[#1C1C1C]'
                                        : 'bg-[#EBEAE6] text-[#363636] border-[#D8D6D0]'
                                }`}>
                                    {isResumeGrounded
                                        ? `Resume-Grounded${resumeSection ? ` · ${resumeSection}` : ''}`
                                        : 'General Role / JD'}
                                </span>
                                {category && (
                                    <span className='text-[10px] font-semibold bg-[#F5F4F0] text-[#363636] border border-[#D8D6D0] px-2 py-0.5 rounded-full'>
                                        {category}
                                    </span>
                                )}
                                {difficulty && (
                                    <span className='text-[10px] font-semibold bg-[#F5F4F0] text-[#5E5C58] border border-[#D8D6D0] px-2 py-0.5 rounded-full'>
                                        {difficulty}
                                    </span>
                                )}
                                {note && (
                                    <span className='text-[10px] font-semibold bg-[#EBEAE6] text-[#1C1C1C] border border-[#C8BEB0] px-2 py-0.5 rounded-full'>
                                        Has Note
                                    </span>
                                )}
                            </div>
                        )}
                    </div>
                </button>

                {/* Always-visible accessible action buttons */}
                <div className='flex items-center gap-1.5 shrink-0'>
                    <button
                        type='button'
                        onClick={onTogglePin}
                        aria-label={isPinned ? 'Unpin question' : 'Pin question'}
                        aria-pressed={Boolean(isPinned)}
                        title={isPinned ? 'Unpin' : 'Pin'}
                        className={`flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1.5 rounded-lg border cursor-pointer transition-colors ${
                            isPinned
                                ? 'bg-[#111111] text-[#FDFCF9] border-[#111111]'
                                : 'neu-raised text-[#363636] border-[#D8D6D0] hover:bg-[#EBEAE6]'
                        }`}
                    >
                        {isPinned ? <LuPinOff className='text-xs' aria-hidden='true' /> : <LuPin className='text-xs' aria-hidden='true' />}
                    </button>

                    {typeof onSaveNote === "function" && (
                        <button
                            type='button'
                            aria-label='Toggle personal study note'
                            aria-pressed={showNoteEditor}
                            title='Personal Note'
                            className={`flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1.5 rounded-lg border cursor-pointer transition-colors ${
                                note || showNoteEditor
                                    ? 'bg-[#111111] text-[#FDFCF9] border-[#111111]'
                                    : 'neu-raised text-[#363636] border-[#D8D6D0] hover:bg-[#EBEAE6]'
                            }`}
                            onClick={() => {
                                setIsExpanded(true);
                                setShowNoteEditor((prev) => !prev);
                            }}
                        >
                            <LuMessageSquarePlus className='text-xs' aria-hidden='true' />
                        </button>
                    )}

                    <button
                        type='button'
                        aria-label='Open AI concept explanation'
                        title='Learn More'
                        className='flex items-center gap-1.5 text-[11px] font-semibold neu-raised text-[#1C1C1C] px-2.5 py-1.5 rounded-lg border border-[#D8D6D0] hover:bg-[#EBEAE6] cursor-pointer transition-colors'
                        onClick={() => {
                            setIsExpanded(true);
                            onLearnMore();
                        }}
                    >
                        <LuSparkles className='text-xs text-[#363636]' aria-hidden='true' />
                        <span className='hidden md:inline'>Explain</span>
                    </button>

                    <button
                        type='button'
                        onClick={toggleExpand}
                        aria-label={isExpanded ? 'Collapse answer' : 'Expand answer'}
                        aria-expanded={isExpanded}
                        className='text-[#5E5C58] hover:text-[#1C1C1C] cursor-pointer p-1 rounded-lg hover:bg-[#EBEAE6] transition-colors'
                    >
                        <LuChevronDown
                            size={18}
                            aria-hidden='true'
                            className={`transform transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`}
                        />
                    </button>
                </div>
            </div>

            {/* Answer & Resume Details section */}
            <div
                className='overflow-hidden transition-all duration-350 ease-in-out'
                style={{ maxHeight: `${height}px` }}
            >
                <div ref={contentRef} className='mx-4 mb-4 space-y-3'>
                    {/* Resume source evidence quote */}
                    {isResumeMode && isResumeGrounded && evidence && (
                        <div className='bg-white border border-gray-200 rounded-xl px-4 py-3 text-xs text-gray-600 flex items-start gap-2'>
                            <LuQuote className='text-black shrink-0 mt-0.5' />
                            <div>
                                <span className='font-semibold text-black'>
                                    Resume Evidence ({resumeSection || "Resume"}):
                                </span>{" "}
                                <span className='italic'>“{evidence}”</span>
                            </div>
                        </div>
                    )}

                    {/* Suggested Answer Visibility Control + Answer */}
                    <div className='text-gray-700 bg-gray-50 px-5 py-4 rounded-xl border border-gray-100'>
                        {isResumeMode && (
                            <div className='flex items-center justify-between gap-2 mb-3 pb-2 border-b border-gray-200/70'>
                                <span className='text-[11px] font-bold uppercase tracking-wider text-gray-500'>
                                    Suggested Answer
                                </span>
                                <button
                                    type='button'
                                    onClick={() => setShowAnswer((v) => !v)}
                                    className='inline-flex items-center gap-1.5 text-[11px] font-semibold text-black bg-white border border-gray-200 hover:border-gray-400 px-2.5 py-1 rounded-lg cursor-pointer'
                                >
                                    {showAnswer ? <LuEyeOff className='text-xs' /> : <LuEye className='text-xs' />}
                                    {showAnswer ? 'Hide Answer' : 'Show Answer'}
                                </button>
                            </div>
                        )}

                        {showAnswer ? (
                            <AIResponsePreview content={answer} />
                        ) : (
                            <p className='text-xs text-gray-400 italic py-2'>
                                Suggested answer hidden for self-practice. Click “Show Answer” when ready.
                            </p>
                        )}
                    </div>

                    {/* Concept rationale + follow-up questions */}
                    {isResumeMode && (explanation || (Array.isArray(followUpQuestions) && followUpQuestions.length > 0)) && (
                        <div className='bg-white border border-gray-200 rounded-xl px-4 py-3 space-y-2.5'>
                            {explanation && (
                                <div>
                                    <p className='text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1'>
                                        Concept &amp; Interviewer Rationale
                                    </p>
                                    <p className='text-xs text-gray-600 leading-relaxed'>{explanation}</p>
                                </div>
                            )}
                            {Array.isArray(followUpQuestions) && followUpQuestions.length > 0 && (
                                <div className='pt-1'>
                                    <p className='text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1'>
                                        Potential Follow-Up Questions
                                    </p>
                                    <ul className='list-disc pl-4 space-y-1 text-xs text-gray-700'>
                                        {followUpQuestions.map((fq, idx) => (
                                            <li key={idx}>{fq}</li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Saved Note preview or Inline Note Editor */}
                    {(note || showNoteEditor) && typeof onSaveNote === "function" && (
                        <div className='bg-[#F5F4F0] border border-[#D8D6D0] rounded-xl px-4 py-3'>
                            {showNoteEditor ? (
                                <form onSubmit={handleNoteSubmit} className='space-y-2'>
                                    <label htmlFor={noteInputId} className='block text-[11px] font-bold uppercase tracking-wider text-[#363636]'>
                                        Personal Study Note
                                    </label>
                                    <textarea
                                        id={noteInputId}
                                        rows={3}
                                        value={noteDraft}
                                        onChange={(e) => setNoteDraft(e.target.value)}
                                        placeholder='Add key takeaways, formulas, or STAR bullet points...'
                                        className='w-full text-xs text-[#1C1C1C] neu-inset border border-[#D8D6D0] rounded-lg p-2.5 focus:border-[#1C1C1C]'
                                    />
                                    <div className='flex items-center justify-end gap-2'>
                                        <button
                                            type='button'
                                            onClick={() => {
                                                setNoteDraft(note || "");
                                                setShowNoteEditor(false);
                                            }}
                                            className='text-xs font-medium text-[#5E5C58] hover:text-[#1C1C1C] px-3 py-1.5 cursor-pointer'
                                        >
                                            Cancel
                                        </button>
                                        <button
                                            type='submit'
                                            disabled={isSavingNote}
                                            className='text-xs font-semibold bg-[#111111] text-[#FDFCF9] px-3.5 py-1.5 rounded-lg hover:bg-[#363636] disabled:opacity-50 cursor-pointer'
                                        >
                                            {isSavingNote ? 'Saving...' : 'Save Note'}
                                        </button>
                                    </div>
                                </form>
                            ) : (
                                <div className='flex items-start justify-between gap-3'>
                                    <div className='text-xs text-[#363636]'>
                                        <span className='font-bold text-[#1C1C1C]'>Your Note: </span>
                                        <span className='whitespace-pre-line'>{note}</span>
                                    </div>
                                    <button
                                        type='button'
                                        onClick={() => setShowNoteEditor(true)}
                                        className='text-[11px] font-semibold text-[#5E5C58] hover:text-[#1C1C1C] shrink-0 cursor-pointer'
                                    >
                                        Edit
                                    </button>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default QuestionCard;
