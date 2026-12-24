'use client'
import * as D from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from './button'

export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  close = 'Close',
}: {
  open: boolean
  onClose: () => void
  title: string
  description: string
  children: ReactNode
  close?: string
}) {
  return (
    <D.Root
      open={open}
      onOpenChange={(v) => {
        if (!v) onClose()
      }}
    >
      <D.Portal>
        <D.Overlay className="scrim" />
        <D.Content className="dialog">
          <D.Title>{title}</D.Title>
          <D.Description>{description}</D.Description>
          {children}
          <D.Close asChild>
            <Button className="close" variant="ghost" size="icon" aria-label={close}>
              <X />
            </Button>
          </D.Close>
        </D.Content>
      </D.Portal>
    </D.Root>
  )
}
