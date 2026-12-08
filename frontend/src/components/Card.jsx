export default function Card({
  title,
  subtitle,
  value,
  icon: Icon,
  trend,
  trendLabel,
  className = '',
  children,
  onClick,
  iconColor = 'primary',
}) {
  const iconColors = {
    primary: 'bg-primary-50 text-primary-600',
    success: 'bg-success-50 text-success-600',
    warning: 'bg-warning-50 text-warning-600',
    danger: 'bg-danger-50 text-danger-600',
    info: 'bg-info-50 text-info-600',
    surface: 'bg-surface-100 text-surface-600',
  };

  return (
    <div
      onClick={onClick}
      className={`bg-white rounded-xl border border-surface-200 p-6 transition-all duration-200 ${
        onClick ? 'cursor-pointer hover:shadow-lg hover:border-primary-200' : 'shadow-sm'
      } ${className}`}
    >
      <div className="relative z-10">
        {/* Header row */}
        {(title || Icon) && (
          <div className="flex items-start justify-between mb-4">
            <div className="flex-1">
              {title && (
                <p className="text-sm font-semibold text-surface-600 uppercase tracking-wide">
                  {title}
                </p>
              )}
              {subtitle && (
                <p className="text-xs text-surface-400 mt-0.5">
                  {subtitle}
                </p>
              )}
            </div>
            {Icon && (
              <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${iconColors[iconColor] || iconColors.primary}`}>
                <Icon className="w-5 h-5" />
              </div>
            )}
          </div>
        )}

        {/* Value */}
        {value !== undefined && (
          <p className="text-3xl font-bold text-surface-900 tracking-tight">
            {value}
          </p>
        )}

        {/* Trend */}
        {trend !== undefined && (
          <div className="flex items-center gap-1.5 mt-2">
            <span
              className={`text-xs font-medium px-2 py-0.5 rounded-md ${
                trend >= 0
                  ? 'bg-success-50 text-success-700'
                  : 'bg-danger-50 text-danger-700'
              }`}
            >
              {trend >= 0 ? '↑' : '↓'} {Math.abs(trend)}%
            </span>
            {trendLabel && (
              <span className="text-xs text-surface-500">
                {trendLabel}
              </span>
            )}
          </div>
        )}

        {/* Custom children */}
        {children && <div className={title || value ? 'mt-4' : ''}>{children}</div>}
      </div>
    </div>
  );
}
