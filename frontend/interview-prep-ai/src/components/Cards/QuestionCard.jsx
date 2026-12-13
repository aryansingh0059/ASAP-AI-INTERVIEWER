import React, { useEffect, useRef, useState } from 'react'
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
        <div className={`bg-white rounded-2xl mb-3 overflow-hidden border transition-all duration-300 group ${
            isExpanded
                ? 'border-gray-200 shadow-lg shadow-gray-100/80'
                : 'border-gray-100 shadow-sm hover:shadow-md hover:border-gray-200'
        } ${isPinned ? 'ring-1 ring-black/10' : ''}`}>

            {/* Question row */}
            <div className='flex items-start justify-between gap-3 px-5 py-4 cursor-pointer' onClick={toggleExpand}>
                <div className='flex items-start gap-3 flex-1 min-w-0'>
                    {/* Q badge */}
                    <span className={`flex-shrink-0 w-6 h-6 rounded-lg flex items-center justify-center text-[10px] font-bold mt-0.5 transition-colors duration-200 ${
                        isExpanded ? 'bg-black text-white' : 'bg-gray-100 text-gray-500'
                    }`}>
                        Q
                    </span>
                    <div className='flex-1 min-w-0'>
                        <h3 className='text-[13px] md:text-[14px] font-medium text-gray-800 leading-relaxed'>
                            {question}
                        </h3>
                        {isResumeMode && (
                            <div className='flex flex-wrap items-center gap-1.5 mt-2'>
                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                    isResumeGrounded
                                        ? 'bg-black text-white'
                                        : 'bg-gray-100 text-gray-600 border border-gray-200'
                                }`}>
                                    {isResumeGrounded
                                        ? `Resume-Grounded${resumeSection ? ` · ${resumeSection}` : ''}`
                                        : 'General Role / JD'}
                                </span>
                                {category && (
                                    <span className='text-[10px] font-semibold bg-gray-50 text-gray-700 border border-gray-200 px-2 py-0.5 rounded-full'>
                                        {category}
                                    </span>
                                )}
                                {difficulty && (
                                    <span className='text-[10px] font-semibold bg-gray-50 text-gray-500 border border-gray-200 px-2 py-0.5 rounded-full'>
                                        {difficulty}
                                    </span>
                                )}
                                {note && (
                                    <span className='text-[10px] font-semibold bg-gray-100 text-black px-2 py-0.5 rounded-full'>
                                        Has Note
                                    </span>
                                )}
                            </div>
                        )}
                    </div>
                </div>

                {/* Action buttons */}
                <div className='flex items-center gap-1.5 flex-shrink-0' onClick={(e) => e.stopPropagation()}>
                    <div className={`flex gap-1.5 ${isExpanded ? 'flex' : 'hidden group-hover:flex'} transition-all duration-200`}>
                        {/* Pin button */}
                        <button
                            className={`flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1.5 rounded-lg border cursor-pointer transition-all duration-200 ${
                                isPinned
                                    ? 'bg-black text-white border-black'
                                    : 'bg-gray-50 text-gray-500 border-gray-200 hover:border-gray-400 hover:bg-gray-100'
                            }`}
                            onClick={onTogglePin}
                            title={isPinned ? 'Unpin' : 'Pin'}
                        >
                            {isPinned ? <LuPinOff className='text-xs' /> : <LuPin className='text-xs' />}
                        </button>

                        {/* Note toggle */}
                        {typeof onSaveNote === "function" && (
                            <button
                                type='button'
                                className={`flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1.5 rounded-lg border cursor-pointer transition-all duration-200 ${
                                    note || showNoteEditor
                                        ? 'bg-black text-white border-black'
                                        : 'bg-gray-50 text-gray-600 border-gray-200 hover:border-gray-400 hover:bg-gray-100'
                                }`}
                                onClick={() => {
                                    setIsExpanded(true);
                                    setShowNoteEditor((prev) => !prev);
                                }}
                                title='Personal Note'
                            >
                                <LuMessageSquarePlus className='text-xs' />
                            </button>
                        )}

                        {/* Learn More button */}
                        <button
                            className='flex items-center gap-1.5 text-[11px] font-semibold bg-gray-50 text-gray-600 px-2.5 py-1.5 rounded-lg border border-gray-200 hover:border-gray-400 hover:bg-gray-100 cursor-pointer transition-all duration-200'
                            onClick={() => {
                                setIsExpanded(true);
                                onLearnMore();
                            }}
                        >
                            <LuSparkles className='text-xs' />
                            <span className='hidden md:block'>Learn More</span>
                        </button>
                    </div>

                    {/* Chevron */}
                    <button className='text-gray-300 hover:text-gray-600 cursor-pointer p-0.5 transition-colors duration-200'>
                        <LuChevronDown
                            size={18}
                            className={`transform transition-transform duration-300 ${isExpanded ? 'rotate-180' : ''}`}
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
                        <div className='bg-white border border-gray-200 rounded-xl px-4 py-3'>
                            {showNoteEditor ? (
                                <form onSubmit={handleNoteSubmit} className='space-y-2'>
                                    <label className='block text-[11px] font-bold uppercase tracking-wider text-gray-500'>
                                        Personal Study Note
                                    </label>
                                    <textarea
                                        rows={3}
                                        value={noteDraft}
                                        onChange={(e) => setNoteDraft(e.target.value)}
                                        placeholder='Add key takeaways, formulas, or STAR bullet points...'
                                        className='w-full text-xs text-gray-800 border border-gray-200 rounded-lg p-2.5 focus:outline-none focus:border-black'
                                    />
                                    <div className='flex items-center justify-end gap-2'>
                                        <button
                                            type='button'
                                            onClick={() => {
                                                setNoteDraft(note || "");
                                                setShowNoteEditor(false);
                                            }}
                                            className='text-xs font-medium text-gray-500 hover:text-black px-3 py-1.5 cursor-pointer'
                                        >
                                            Cancel
                                        </button>
                                        <button
                                            type='submit'
                                            disabled={isSavingNote}
                                            className='text-xs font-semibold bg-black text-white px-3.5 py-1.5 rounded-lg hover:bg-gray-800 disabled:opacity-50 cursor-pointer'
                                        >
                                            {isSavingNote ? 'Saving...' : 'Save Note'}
                                        </button>
                                    </div>
                                </form>
                            ) : (
                                <div className='flex items-start justify-between gap-3'>
                                    <div className='text-xs text-gray-700'>
                                        <span className='font-bold text-black'>Your Note: </span>
                                        <span className='whitespace-pre-line'>{note}</span>
                                    </div>
                                    <button
                                        type='button'
                                        onClick={() => setShowNoteEditor(true)}
                                        className='text-[11px] font-semibold text-gray-500 hover:text-black shrink-0 cursor-pointer'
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
