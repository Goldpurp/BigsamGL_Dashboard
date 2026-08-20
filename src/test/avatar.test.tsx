import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Avatar } from '../components/ui'

describe('universal avatar', () => {
  it('normalizes initials and applies one explicit size class', () => {
    const markup=renderToStaticMarkup(<Avatar initials="  bigsam administrator " size="sm" tone="green"/>)

    expect(markup).toContain('avatar avatar-sm tone-green')
    expect(markup).toContain('>BA</span>')
    expect(markup).toContain('aria-hidden="true"')
  })

  it('uses the person name when initials are absent and supports an accessible label', () => {
    const markup=renderToStaticMarkup(<Avatar name="Daniel Egbeda" size="xl" label="Daniel Egbeda profile"/>)

    expect(markup).toContain('avatar-xl')
    expect(markup).toContain('role="img"')
    expect(markup).toContain('aria-label="Daniel Egbeda profile"')
    expect(markup).toContain('>DE</span>')
  })
})
