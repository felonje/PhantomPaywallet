import React, { ReactNode } from 'react';
import { GripVertical, X, Settings } from 'lucide-react';
import { cn } from '../../lib/utils';

interface WidgetBaseProps {
  id: string;
  title: string;
  children: ReactNode;
  isEditing?: boolean;
  onRemove?: (id: string) => void;
  className?: string;
}

export const WidgetBase: React.FC<WidgetBaseProps> = ({
  id,
  title,
  children,
  isEditing = false,
  onRemove,
  className = '',
}) => {
  return (
    <div 
      className={cn(
        'relative bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700 overflow-hidden',
        'transition-all duration-200 hover:shadow-md',
        className
      )}
    >
      <div className="flex items-center justify-between p-3 border-b border-gray-100 dark:border-gray-700">
        <div className="flex items-center space-x-2">
          {isEditing && (
            <button 
              className="text-gray-400 hover:text-gray-600 dark:text-gray-400 dark:hover:text-gray-200 cursor-grab active:cursor-grabbing"
              onMouseDown={(e) => e.stopPropagation()}
              onTouchStart={(e) => e.stopPropagation()}
            >
              <GripVertical size={16} />
            </button>
          )}
          <h3 className="text-sm font-medium text-gray-700 dark:text-gray-200">
            {title}
          </h3>
        </div>
        <div className="flex items-center space-x-2">
          {isEditing && onRemove && (
            <button
              onClick={() => onRemove(id)}
              className="text-gray-400 hover:text-red-500 transition-colors"
              aria-label={`Remove ${title} widget`}
            >
              <X size={16} />
            </button>
          )}
          <button 
            className="text-gray-400 hover:text-blue-500 transition-colors"
            aria-label={`Configure ${title}`}
          >
            <Settings size={16} />
          </button>
        </div>
      </div>
      <div className="p-4">
        {children}
      </div>
    </div>
  );
};

export default WidgetBase;
