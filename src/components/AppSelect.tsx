import { Check, ChevronDown, LockKeyhole } from 'lucide-react'
import {
  Children,
  Fragment,
  isValidElement,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FocusEvent as ReactFocusEvent,
  type KeyboardEvent,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react'
import { createPortal } from 'react-dom'

type NativeSelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, 'multiple'>

type SelectOption = {
  value: string
  label: ReactNode
  disabled: boolean
  group?: string
}

type MenuPosition = {
  left: number
  top: number
  width: number
}

function nodeText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(nodeText).join('')
  if (isValidElement<{ children?: ReactNode }>(node)) return nodeText(node.props.children)
  return ''
}

function collectOptions(children: ReactNode, group?: string): SelectOption[] {
  const options: SelectOption[] = []

  Children.forEach(children, (child) => {
    if (!isValidElement<{ children?: ReactNode; value?: string | number; disabled?: boolean; label?: string }>(child)) return

    if (child.type === Fragment) {
      options.push(...collectOptions(child.props.children, group))
      return
    }

    if (child.type === 'optgroup') {
      options.push(...collectOptions(child.props.children, child.props.label))
      return
    }

    if (child.type !== 'option') return
    const text = nodeText(child.props.children).trim()
    options.push({
      value: String(child.props.value ?? text),
      label: child.props.children,
      disabled: Boolean(child.props.disabled),
      group,
    })
  })

  return options
}

function stringValue(value: NativeSelectProps['value'] | NativeSelectProps['defaultValue']) {
  if (Array.isArray(value)) return String(value[0] ?? '')
  return value === undefined || value === null ? '' : String(value)
}

function menuPosition(element: HTMLElement, optionCount: number): MenuPosition {
  const rect = element.getBoundingClientRect()
  const viewportPadding = 8
  // Drawers use a fixed action bar at the bottom. Keep portal menus above that
  // reserved area so the final option remains visible and clickable.
  const bottomActionSafeArea = 72
  const viewportBottom = Math.max(viewportPadding + 44, window.innerHeight - bottomActionSafeArea)
  const availableWidth = Math.max(180, window.innerWidth - viewportPadding * 2)
  const width = Math.min(Math.max(rect.width, 220), Math.min(520, availableWidth))
  const left = Math.min(Math.max(viewportPadding, rect.left), window.innerWidth - width - viewportPadding)
  const availableHeight = Math.max(44, viewportBottom - viewportPadding)
  const estimatedHeight = Math.min(Math.max(optionCount * 29 + 8, 44), 240, availableHeight)
  const roomBelow = Math.max(0, viewportBottom - rect.bottom)
  const openAbove = roomBelow < Math.min(estimatedHeight, 220) && rect.top > roomBelow
  const top = openAbove
    ? Math.max(viewportPadding, rect.top - estimatedHeight - 6)
    : Math.min(viewportBottom - estimatedHeight, rect.bottom + 6)

  return { left, top, width }
}

export function AppSelect({
  children,
  className,
  id,
  disabled,
  value,
  defaultValue,
  onChange,
  onBlur,
  onFocus,
  required,
  name,
  form,
  title,
  ...nativeProps
}: NativeSelectProps) {
  const generatedId = useId()
  const triggerId = id ?? `app-select-${generatedId}`
  const listboxId = `${triggerId}-listbox`
  const nativeId = `${triggerId}-native`
  const triggerRef = useRef<HTMLButtonElement>(null)
  const nativeRef = useRef<HTMLSelectElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const options = useMemo(() => collectOptions(children), [children])
  const controlled = value !== undefined
  const firstValue = stringValue(defaultValue) || options.find((option) => !option.disabled)?.value || ''
  const [internalValue, setInternalValue] = useState(firstValue)
  const selectedValue = controlled ? stringValue(value) : internalValue
  const selectedOption = options.find((option) => option.value === selectedValue) ?? options.find((option) => !option.disabled)
  const selectedIndex = Math.max(0, options.findIndex((option) => option.value === selectedOption?.value))
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(selectedIndex)
  const [position, setPosition] = useState<MenuPosition>({ left: 8, top: 8, width: 220 })

  const openMenu = () => {
    if (disabled || !triggerRef.current || options.length === 0) return
    setPosition(menuPosition(triggerRef.current, options.length))
    setActiveIndex(selectedIndex)
    setOpen(true)
  }

  const closeMenu = (restoreFocus = false) => {
    setOpen(false)
    if (restoreFocus) window.requestAnimationFrame(() => triggerRef.current?.focus())
  }

  const choose = (option: SelectOption) => {
    if (option.disabled) return
    const nativeSelect = nativeRef.current
    if (nativeSelect) {
      nativeSelect.value = option.value
      nativeSelect.dispatchEvent(new Event('change', { bubbles: true }))
      setInternalValue(nativeSelect.value)
    } else {
      setInternalValue(option.value)
    }
    closeMenu(true)
  }

  const moveActive = (direction: 1 | -1) => {
    if (!options.length) return
    let next = activeIndex
    for (let count = 0; count < options.length; count += 1) {
      next = (next + direction + options.length) % options.length
      if (!options[next]?.disabled) break
    }
    setActiveIndex(next)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return
    if (!open && ['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
      event.preventDefault()
      openMenu()
      return
    }
    if (!open) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      moveActive(1)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      moveActive(-1)
    } else if (event.key === 'Home') {
      event.preventDefault()
      setActiveIndex(Math.max(0, options.findIndex((option) => !option.disabled)))
    } else if (event.key === 'End') {
      event.preventDefault()
      let lastEnabled = options.length - 1
      while (lastEnabled > 0 && options[lastEnabled]?.disabled) lastEnabled -= 1
      setActiveIndex(Math.max(0, lastEnabled))
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      const active = options[activeIndex]
      if (active) choose(active)
    } else if (event.key === 'Escape') {
      event.preventDefault()
      closeMenu(true)
    } else if (event.key === 'Tab') {
      closeMenu()
    }
  }

  useEffect(() => {
    if (!open) return
    let positionFrame = 0

    const closeFromOutside = (event: PointerEvent) => {
      const target = event.target as Node
      if (!triggerRef.current?.contains(target) && !menuRef.current?.contains(target)) closeMenu()
    }

    const refreshPosition = () => {
      window.cancelAnimationFrame(positionFrame)
      positionFrame = window.requestAnimationFrame(() => {
        const trigger = triggerRef.current
        if (!trigger?.isConnected) {
          closeMenu()
          return
        }
        setPosition(menuPosition(trigger, options.length))
      })
    }

    const handleScroll = (event: Event) => {
      const target = event.target
      // The list is rendered in a portal, so its own scrolling also reaches
      // this captured window listener. Keep the menu open while staff browse
      // its options; only reposition it when the surrounding drawer/page moves.
      if (target instanceof Node && menuRef.current?.contains(target)) return
      refreshPosition()
    }

    document.addEventListener('pointerdown', closeFromOutside, true)
    window.addEventListener('resize', refreshPosition)
    window.addEventListener('scroll', handleScroll, true)
    return () => {
      window.cancelAnimationFrame(positionFrame)
      document.removeEventListener('pointerdown', closeFromOutside, true)
      window.removeEventListener('resize', refreshPosition)
      window.removeEventListener('scroll', handleScroll, true)
    }
  }, [open, options.length])

  useEffect(() => {
    if (!open) return
    menuRef.current?.querySelector<HTMLElement>(`[data-option-index="${activeIndex}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [activeIndex, open])

  const ariaLabel = nativeProps['aria-label']
  const ariaLabelledBy = nativeProps['aria-labelledby']
  const ariaDescribedBy = nativeProps['aria-describedby']
  const ariaInvalid = nativeProps['aria-invalid']

  return (
    <div
      className={`app-select ${disabled ? 'app-select-readonly' : ''}`}
      data-readonly={disabled || undefined}
    >
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        className={`${className ?? ''} app-select-trigger`}
        disabled={disabled}
        title={title}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-activedescendant={open ? `${listboxId}-option-${activeIndex}` : undefined}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-describedby={ariaDescribedBy}
        aria-invalid={ariaInvalid}
        aria-required={required}
        aria-readonly={disabled || undefined}
        data-readonly={disabled || undefined}
        onClick={(event) => {
          event.stopPropagation()
          open ? closeMenu() : openMenu()
        }}
        onKeyDown={handleKeyDown}
        onFocus={(event) => onFocus?.(event as unknown as ReactFocusEvent<HTMLSelectElement>)}
        onBlur={(event) => onBlur?.(event as unknown as ReactFocusEvent<HTMLSelectElement>)}
      >
        <span className={`app-select-value ${selectedValue === '' ? 'placeholder' : ''}`}>{selectedOption?.label ?? 'Choose an option'}</span>
        {disabled
          ? <LockKeyhole className="app-select-lock" size={14} aria-hidden="true" />
          : <ChevronDown className={`app-select-chevron ${open ? 'open' : ''}`} size={16} aria-hidden="true" />}
      </button>

      <select
        {...nativeProps}
        ref={nativeRef}
        id={nativeId}
        className="app-select-native"
        value={controlled ? selectedValue : undefined}
        defaultValue={controlled ? undefined : firstValue}
        disabled={disabled}
        required={required}
        name={name}
        form={form}
        tabIndex={-1}
        aria-hidden="true"
        onChange={onChange}
      >
        {children}
      </select>

      {open && createPortal(
        <div
          ref={menuRef}
          id={listboxId}
          className="app-select-menu"
          role="listbox"
          aria-labelledby={ariaLabelledBy ?? triggerId}
          style={{ left:position.left, top:position.top, width:position.width }}
        >
          {options.map((option, index) => {
            const groupChanged = option.group && option.group !== options[index - 1]?.group
            const selected = option.value === selectedValue
            return <Fragment key={`${option.value}-${index}`}>
              {groupChanged && <div className="app-select-group">{option.group}</div>}
              <button
                id={`${listboxId}-option-${index}`}
                data-option-index={index}
                className={`app-select-option ${selected ? 'selected' : ''} ${activeIndex === index ? 'active' : ''}`}
                type="button"
                role="option"
                aria-selected={selected}
                disabled={option.disabled}
                onPointerMove={() => !option.disabled && setActiveIndex(index)}
                onClick={(event) => {
                  event.stopPropagation()
                  choose(option)
                }}
              >
                <span>{option.label}</span>
                {selected && <Check size={9} aria-hidden="true" />}
              </button>
            </Fragment>
          })}
        </div>,
        document.body,
      )}
    </div>
  )
}
