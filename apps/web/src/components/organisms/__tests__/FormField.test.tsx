import { fireEvent, screen } from '@testing-library/react'
import { describe, expect, it } from 'vite-plus/test'
import { z } from 'zod'

import { useAppForm } from '@/lib/form'
import { renderWithProviders } from '@/test/render'

const schema = z.object({
  name: z.string(),
  message: z.string().min(1, 'Message is required')
})

const TestForm = () => {
  const form = useAppForm({
    defaultValues: { name: '', message: '' },
    validators: { onChange: schema }
  })

  return (
    <form.AppForm>
      <form.AppField name="name">
        {(field) => <field.Input label="Name" />}
      </form.AppField>
      <form.AppField name="message">
        {(field) => <field.Textarea label="Message" />}
      </form.AppField>
    </form.AppForm>
  )
}

describe('FormInput and FormTextarea', () => {
  it('binds the input to its field', async () => {
    await renderWithProviders(<TestForm />)
    const input = screen.getByLabelText<HTMLInputElement>('Name')

    fireEvent.change(input, { target: { value: 'Ada' } })

    expect(input.id).toBe('name')
    expect(input.name).toBe('name')
    expect(input.value).toBe('Ada')
  })

  it('binds the textarea to its field', async () => {
    await renderWithProviders(<TestForm />)
    const textarea = screen.getByLabelText<HTMLTextAreaElement>('Message')

    fireEvent.change(textarea, { target: { value: 'Hello' } })

    expect(textarea.id).toBe('message')
    expect(textarea.name).toBe('message')
    expect(textarea.value).toBe('Hello')
  })

  it('marks a touched invalid textarea aria-invalid', async () => {
    await renderWithProviders(<TestForm />)
    const textarea = screen.getByLabelText('Message')

    fireEvent.change(textarea, { target: { value: 'Hello' } })
    fireEvent.change(textarea, { target: { value: '' } })
    fireEvent.blur(textarea)

    expect(
      (await screen.findByLabelText('Message')).getAttribute('aria-invalid')
    ).toBe('true')
    expect(screen.getByText('Message is required')).toBeDefined()
  })
})
