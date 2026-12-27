'use client'

import * as React from 'react'
import { Node, mergeAttributes } from '@tiptap/core'
import { NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react'
import { Trash2, ChevronDown } from 'lucide-react'
import { SERMON_BLOCKS, blockLabel } from '@/lib/documents/tiptap-utils'

function SermonBlockView({ node, updateAttributes, deleteNode, editor }: NodeViewProps) {
  const blockType = String(node.attrs.blockType ?? 'TOPICOS')
  const label = String(node.attrs.label ?? blockLabel(blockType))
  const [open, setOpen] = React.useState(false)
  const editable = editor.isEditable

  return (
    <NodeViewWrapper className="sermon-block" data-sermon-block={blockType}>
      <div className="mb-2 flex items-center justify-between gap-2">
        {editable ? (
          <div className="relative">
            <button type="button" onClick={() => setOpen((v) => !v)} className="sermon-block-label inline-flex items-center gap-1 hover:underline" contentEditable={false}>
              {label} <ChevronDown className="h-3 w-3" />
            </button>
            {open && (
              <div className="absolute left-0 top-6 z-30 max-h-64 w-56 overflow-y-auto rounded-lg border border-border bg-popover p-1 shadow-xl" contentEditable={false}>
                {SERMON_BLOCKS.map((block) => (
                  <button key={block.type} type="button" onClick={() => { updateAttributes({ blockType: block.type, label: block.label }); setOpen(false) }}
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs hover:bg-muted">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: block.color }} />
                    {block.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="sermon-block-label">{label}</div>
        )}
        {editable && (
          <button type="button" onClick={deleteNode} className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-destructive" title="Remover bloco" contentEditable={false}>
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      <NodeViewContent className="sermon-prose" />
    </NodeViewWrapper>
  )
}

export const SermonBlockExtension = Node.create({
  name: 'sermonBlock',
  group: 'block',
  content: 'block+',
  defining: true,
  isolating: true,
  draggable: true,
  selectable: true,

  addAttributes() {
    return {
      blockType: {
        default: 'TOPICOS',
        parseHTML: (element) => element.getAttribute('data-sermon-block') ?? 'TOPICOS',
        renderHTML: (attributes) => ({ 'data-sermon-block': attributes.blockType }),
      },
      label: {
        default: 'Tópicos e subtópicos',
        parseHTML: (element) => element.getAttribute('data-label') ?? element.querySelector('.sermon-block-label')?.textContent ?? blockLabel(element.getAttribute('data-sermon-block') ?? 'TOPICOS'),
        renderHTML: (attributes) => ({ 'data-label': attributes.label }),
      },
    }
  },

  parseHTML() {
    return [{ tag: 'section[data-sermon-block]' }]
  },

  renderHTML({ HTMLAttributes }) {
    return ['section', mergeAttributes(HTMLAttributes, { class: 'sermon-block' }), 0]
  },

  addNodeView() {
    return ReactNodeViewRenderer(SermonBlockView)
  },

})
