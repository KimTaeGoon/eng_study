/** **굵게** 표시와 줄바꿈만 지원하는 간단한 렌더러 (문제 지문·해설용) */
export default function RichText({ text, className }: { text: string; className?: string }) {
  return (
    <span className={`whitespace-pre-line ${className ?? ''}`}>
      {text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
        part.startsWith('**') && part.endsWith('**') ? (
          <strong key={i} className="font-bold text-blue-700 underline decoration-2 underline-offset-4 dark:text-blue-300">
            {part.slice(2, -2)}
          </strong>
        ) : (
          part
        ),
      )}
    </span>
  )
}
