import React, { useState } from 'react'
import { LuCopy, LuCheck, LuCode } from 'react-icons/lu';
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { oneLight } from 'react-syntax-highlighter/dist/esm/styles/prism';

const AIResponsePreview = ({content}) => {
    if(!content) return null
  return (
    <div className='max-w-4xl mx-auto'>
        <div className='text-[14px] prose prose-slate max-w-none'>
            <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={{
                    code({ className, children, ...props}){
                        const match = /language-(\w+)/.exec(className || "");
                        const language = match ? match[1] : "";
                        const isInline = !className;
                        return !isInline ? (
                            <CodeBlock
                                code={String(children).replace(/\n$/, "")}
                                language={language}
                            />
                        ) : (
                            <code className='px-1.5 py-0.5 bg-[#EBEAE6] border border-[#D8D6D0] rounded text-sm text-[#1C1C1C]' {...props}>
                                {children}
                            </code>
                        );
                    },
                    p({children}){
                        return <p className='mb-4 leading-5'>{children}</p>;
                    },
                    strong({children}){
                        return <strong>{children}</strong>;
                    },
                    em({children}){
                        return <em>{children}</em>;
                    },
                    ul({children}){
                        return <ul className='list-disc pl-6 space-y-2 my-4'>{children}</ul>;
                    },
                    ol({children}){
                        return <ol className='list-decimal pl-6 space-y-2 my-4'>{children}</ol>;
                    },
                    li({children}){
                        return <li className='mb-1'>{children}</li>;
                    },
                    blockquote({children}){
                        return <blockquote className='border-l-4 border-[#C8BEB0] pl-4 italic text-[#363636] my-4'>{children}</blockquote>;
                    },
                    h1({children}){
                        return <h1 className='text-2xl font-bold mt-6 mb-4'>{children}</h1>;
                    },
                    h2({children}){
                        return <h2 className='text-xl font-bold mt-6 mb-3'>{children}</h2>;
                    },
                    h3({children}){
                        return <h3 className='text-lg font-bold mt-5 mb-2'>{children}</h3>;
                    },
                    h4({children}){
                        return <h4 className='text-base font-bold mt-4 mb-2'>{children}</h4>;
                    },
                    a({children,href}){
                        return <a href={href} className='text-[#1C1C1C] font-medium underline underline-offset-2 hover:text-[#363636]'>{children}</a>;
                    },
                    table({children}){
                        return (
                            <div className='overflow-x-auto my-4'>
                                <table className='min-w-full divide-y divide-[#D8D6D0] border border-[#D8D6D0]'>
                                    {children}
                                </table>
                            </div>
                        );
                    },
                    thead({children}){
                        return <thead className='bg-[#EBEAE6]'>{children}</thead>;
                    },
                    tbody({children}){
                        return <tbody className='divide-y divide-[#D8D6D0]'>{children}</tbody>;
                    },
                    tr({children}){
                        return <tr>{children}</tr>;
                    },
                    th({children}){
                        return <th className='px-3 py-2 text-left text-xs font-medium text-[#5E5C58] uppercase tracking-wider'>{children}</th>;
                    },
                    td({children}){
                        return <td className='px-3 py-2 whitespace-nowrap text-sm text-[#1C1C1C]'>{children}</td>;
                    },
                    hr(){
                        return <hr className='my-6 border-[#D8D6D0]'/>;
                    },
                    img({src,alt}){
                        return <img src={src} alt={alt} className='my-4 max-w-full rounded'/>
                    }
                }}
            >
                {content}
            </ReactMarkdown>
        </div>
    </div>
  )
}

function CodeBlock({code, language}){
    const [copied, setCopied] = useState(false);

    const copyCode = () => {
        navigator.clipboard.writeText(code);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    return <div className='relative my-6 rounded-xl overflow-hidden bg-[#F5F4F0] border border-[#D8D6D0]'>
        <div className='flex items-center justify-between px-4 py-2 bg-[#EBEAE6] border-b border-[#D8D6D0]'>
            <div className='flex items-center space-x-2'>
                <LuCode size={16} className='text-[#5E5C58]'/>
                <span className='text-xs font-semibold text-[#363636] uppercase tracking-wide'>
                    {language || "Code"}
                </span>
            </div>
            <button
                onClick={copyCode}
                className='text-[#5E5C58] hover:text-[#1C1C1C] focus:outline-none relative group'
                aria-label='Copy code'
            >
                {copied ? (
                    <LuCheck size={16} className='text-emerald-700'/>
                ) : (
                    <LuCopy size={16} />
                )}
                {copied && (
                    <span className='absolute -top-8 right-0 bg-[#111111] text-[#FDFCF9] text-xs rounded-md px-2 py-1 opacity-90 group-hover:opacity-100 transition'>
                        Copied!
                    </span>
                )}


            </button>
        </div>

        <SyntaxHighlighter
            language={language}
            style={oneLight}
            customStyle={{fontSize:12.5, margin:0, padding:"1rem", background:"transparent"}}
        >
            {code}   
        </SyntaxHighlighter>
    </div>
}

export default AIResponsePreview
