'use client'
import * as D from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { useRef, type ReactNode } from 'react'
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
  // These controlled dialogs can be opened by several different buttons.
  const opener = useRef<{ node: HTMLElement; hash: string } | null>(null)
  return (
    <D.Root
      open={open}
      onOpenChange={(v) => {
        if (!v) onClose()
      }}
    >
      <D.Portal>
        <D.Overlay className="scrim" />
        <D.Content
          className="dialog"
          onOpenAutoFocus={() => {
            const node = document.activeElement
            opener.current =
              node instanceof HTMLElement && node !== document.body
                ? { node, hash: location.hash }
                : null
          }}
          onCloseAutoFocus={(e) => {
            const prior = opener.current
            if (prior?.node.isConnected && prior.hash === location.hash) {
              e.preventDefault()
              prior.node.focus({ preventScroll: true })
            }
          }}
        >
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
