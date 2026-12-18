import * as React from 'react'
import { TextArea as HeroTextArea } from '@heroui/react'

import { useAutosizeFallback } from '@/hooks/use-autosize-fallback'
import { fieldFilled } from '@/lib/field-styles'
import { cn } from '@/lib/utils'

// ADR-003: TextArea de HeroUI (React Aria). `field-sizing-content` lo hace
// crecer; donde falta (Safari < 26.2, Firefox), `useAutosizeFallback`.
function Textarea({ className, placeholder = ' ', ref, ...props }: React.ComponentProps<'textarea'>) {
  const autosize = useAutosizeFallback<HTMLTextAreaElement>(props.value)
  const setRef = React.useCallback(
    (node: HTMLTextAreaElement | null) => {
      autosize.current = node
      if (typeof ref === 'function') ref(node)
      else if (ref) ref.current = node
    },
    [autosize, ref],
  )
  return (
    <HeroTextArea
      ref={setRef}
      data-slot="textarea"
      placeholder={placeholder}
      fullWidth
      className={cn(
        'placeholder:text-muted-foreground flex field-sizing-content min-h-16 text-base md:text-sm',
        fieldFilled,
        className,
      )}
      {...props}
    />
  )
}

export { Textarea }
