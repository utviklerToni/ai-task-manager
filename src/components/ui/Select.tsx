'use client';

import * as RadixSelect from '@radix-ui/react-select';
import { Check, ChevronDown } from 'lucide-react';

export interface SelectOption<T extends string = string> {
   value: T;
   label: string;
}

interface SelectProps<T extends string> {
   value: T;
   onValueChange: (value: T) => void;
   options: SelectOption<T>[];
   'aria-label': string;
   disabled?: boolean;
   size?: 'sm' | 'xs';
   className?: string;
}

const triggerSize = {
   sm: 'h-[34px] text-sm',
   xs: 'h-[30px] text-xs',
};

export default function Select<T extends string>({
   value,
   onValueChange,
   options,
   'aria-label': ariaLabel,
   disabled,
   size = 'sm',
   className = '',
}: SelectProps<T>) {
   return (
      <RadixSelect.Root
         value={value}
         onValueChange={(v) => onValueChange(v as T)}
         disabled={disabled}
      >
         <RadixSelect.Trigger
            aria-label={ariaLabel}
            className={`inline-flex items-center justify-between gap-2 bg-dark-card text-content-primary border border-dark-border rounded-lg pl-3 pr-2.5 cursor-pointer transition-colors hover:border-dark-border2 focus:outline-none focus-visible:border-accent-blue focus-visible:ring-2 focus-visible:ring-accent-blue/20 data-[state=open]:border-accent-blue disabled:cursor-not-allowed disabled:opacity-50 ${triggerSize[size]} ${className}`}
         >
            <RadixSelect.Value />
            <RadixSelect.Icon className='text-content-secondary'>
               <ChevronDown size={14} aria-hidden />
            </RadixSelect.Icon>
         </RadixSelect.Trigger>

         <RadixSelect.Portal>
            <RadixSelect.Content
               position='popper'
               sideOffset={4}
               className='z-[60] min-w-[var(--radix-select-trigger-width)] max-h-[var(--radix-select-content-available-height)] overflow-hidden bg-dark-card border border-dark-border rounded-lg shadow-lg shadow-black/40'
            >
               <RadixSelect.Viewport className='p-1'>
                  {options
                     // Radix reserves the empty string for clearing the value.
                     .filter((o) => o.value !== '')
                     .map((option) => (
                        <RadixSelect.Item
                           key={option.value}
                           value={option.value}
                           className={`relative flex items-center rounded-md pl-7 pr-3 py-1.5 text-content-secondary cursor-pointer select-none outline-none data-[highlighted]:bg-dark-hover data-[highlighted]:text-content-primary data-[state=checked]:text-content-primary data-[disabled]:opacity-50 data-[disabled]:pointer-events-none ${size === 'xs' ? 'text-xs' : 'text-sm'}`}
                        >
                           <RadixSelect.ItemIndicator className='absolute left-2 inline-flex items-center text-accent-blue'>
                              <Check size={14} aria-hidden />
                           </RadixSelect.ItemIndicator>
                           <RadixSelect.ItemText>{option.label}</RadixSelect.ItemText>
                        </RadixSelect.Item>
                     ))}
               </RadixSelect.Viewport>
            </RadixSelect.Content>
         </RadixSelect.Portal>
      </RadixSelect.Root>
   );
}
