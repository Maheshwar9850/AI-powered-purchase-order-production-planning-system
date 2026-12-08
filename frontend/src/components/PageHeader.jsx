export default function PageHeader({ title, description, action }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-8">
      <div className="flex-1">
        <h1 className="text-3xl font-bold text-surface-900 tracking-tight">{title}</h1>
        {description && (
          <p className="text-base text-surface-500 mt-2 leading-relaxed">{description}</p>
        )}
      </div>
      {action && (
        <div className="flex-shrink-0 sm:mt-1">
          {action}
        </div>
      )}
    </div>
  );
}
