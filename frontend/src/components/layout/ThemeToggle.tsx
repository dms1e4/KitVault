import { Moon, Sun } from 'lucide-react';
import { useTheme } from '@/lib/theme';
import { IconButton } from '@/components/ui/Button';
import { cn } from '@/lib/utils';

export function ThemeToggle({ className }: { className?: string }) {
  const { resolved, toggle } = useTheme();
  return (
    <IconButton
      label={resolved === 'dark' ? 'Passa al tema chiaro' : 'Passa al tema scuro'}
      variant="ghost"
      onClick={toggle}
      className={cn('text-muted', className)}
    >
      {resolved === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </IconButton>
  );
}
