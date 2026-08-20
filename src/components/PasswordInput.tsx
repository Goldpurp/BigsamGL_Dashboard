import { Eye, EyeOff } from 'lucide-react'
import { useId, useState, type InputHTMLAttributes } from 'react'

interface PasswordInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  visibilityLabel?: string
}

/** A single accessible password control used by every password form. */
export function PasswordInput({
  className = '',
  disabled,
  id,
  visibilityLabel = 'password',
  ...inputProps
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false)
  const generatedId = useId()
  const resolvedId = id || `password-${generatedId.replace(/:/g, '')}`
  const action = visible ? 'Hide' : 'Show'

  return (
    <div className="password-field">
      <input
        {...inputProps}
        id={resolvedId}
        className={className}
        disabled={disabled}
        type={visible ? 'text' : 'password'}
      />
      <button
        type="button"
        disabled={disabled}
        aria-controls={resolvedId}
        aria-label={`${action} ${visibilityLabel}`}
        aria-pressed={visible}
        title={`${action} ${visibilityLabel}`}
        onClick={() => setVisible((current) => !current)}
      >
        {visible ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  )
}
