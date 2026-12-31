'use client'

import { useEffect, useMemo, useState } from 'react'
import { fetchBookingWords, saveBookingWords, type BookingWord } from '../../../lib/api'
import Allow, { useCan } from '../../../components/Allow'

// The Payment and Cancellation lines of the booking emails, and the paragraph
// about the money in the one sent when a booking is cancelled.
//
// Which sentence a booking gets is worked out by the server from the booking.
// What each one says is typed here, and a sentence left blank goes back to the
// one it came with.

const GROUPS = [
  { id: 'payment', title: 'Payment', about: 'The Payment line, in the emails and on the guest’s booking page.' },
  {
    id: 'cancellation', title: 'Cancellation',
    about: 'The Cancellation line, in the emails. A booking of Pay Now rooms only uses the text written under Rate Plans.',
  },
  {
    id: 'refund', title: 'Refund',
    about: 'The paragraph about the guest’s money, in the email sent when a booking is cancelled. The system never sends a refund itself; your team does.',
  },
] as const

export default function BookingWording() {
  const [words, setWords] = useState<BookingWord[]>([])
  const [sample, setSample] = useState<Record<string, string>>({})
  const [typed, setTyped] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const mayEdit = useCan()('settings', 'update')

  const show = (list: BookingWord[]) => {
    setWords(list)
    setTyped(Object.fromEntries(list.map((w) => [w.key, w.text])))
  }

  useEffect(() => {
    const token = localStorage.getItem('adminToken')
    if (!token) { setError('Admin token not found.'); setLoading(false); return }
    fetchBookingWords(token)
      .then((result) => {
        if (!result.success) { setError(result.message || 'Could not read the wording.'); return }
        setSample(result.sample || {})
        show(result.words || [])
      })
      .catch(() => setError('Unable to connect to server.'))
      .finally(() => setLoading(false))
  }, [])

  const changed = useMemo(() => words.some((w) => typed[w.key] !== w.text), [words, typed])

  const write = (key: string, text: string) => {
    setTyped((all) => ({ ...all, [key]: text }))
    setNote('')
  }

  /** The sentence as a guest would read it, with example values. */
  const reads = (word: BookingWord) =>
    (typed[word.key]?.trim() || word.standard).replace(/\{\{\s*([a-zA-Z]+)\s*\}\}/g, (whole, name) =>
      word.tokens.includes(name) ? sample[name] ?? whole : whole)

  const save = async () => {
    const token = localStorage.getItem('adminToken')
    if (!token) return
    setSaving(true)
    setNote('')
    try {
      const result = await saveBookingWords(token, typed)
      if (result.success) show(result.words || [])
      setNote(result.success ? 'Saved.' : result.message || 'Could not save that.')
    } catch {
      setNote('Unable to connect to server.')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <p className="text-sm text-gray-500">Reading the wording…</p>
  if (error) return <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>

  return (
    <div className="space-y-8">
      <div>
        <h3 className="text-lg font-medium text-gray-900">Booking wording</h3>
        <p className="mt-1 text-sm text-gray-500">
          What a booking’s Payment, Cancellation and refund text says. The system picks the text that fits
          the booking; you choose the words. Leave one blank to go back to the standard text.
        </p>
      </div>

      {GROUPS.filter((group) => words.some((w) => w.group === group.id)).map((group) => (
        <section key={group.id}>
          <h4 className="text-sm font-semibold text-gray-900">{group.title}</h4>
          <p className="mt-0.5 text-xs text-gray-500">{group.about}</p>
          <div className="mt-3 divide-y divide-gray-100 rounded-lg border border-gray-200 bg-white">
            {words.filter((w) => w.group === group.id).map((word) => (
              <div key={word.key} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <label htmlFor={`word-${word.key}`} className="text-sm text-gray-700">{word.when}</label>
                  {mayEdit && typed[word.key] !== word.standard && (
                    <button
                      type="button"
                      onClick={() => write(word.key, word.standard)}
                      className="shrink-0 text-xs text-primary-700 hover:underline"
                    >
                      Use standard text
                    </button>
                  )}
                </div>
                <textarea
                  id={`word-${word.key}`}
                  rows={(typed[word.key] || '').length > 90 ? 3 : 1}
                  maxLength={300}
                  value={typed[word.key] ?? ''}
                  placeholder={word.standard}
                  readOnly={!mayEdit}
                  onChange={(e) => write(word.key, e.target.value)}
                  className="mt-2 w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-primary-500 focus:outline-none"
                />
                {word.tokens.length > 0 && (
                  <p className="mt-1 text-xs text-gray-500">
                    Filled in from the booking:{' '}
                    {word.tokens.map((name) => (
                      <code key={name} className="mr-1 rounded bg-gray-100 px-1 py-0.5 text-gray-700">{`{{${name}}}`}</code>
                    ))}
                    {word.tokens.includes('terms') && '— the link to the hotel’s terms, and it has to stay.'}
                  </p>
                )}
                <p className="mt-1 text-xs text-gray-500">
                  Guest reads: <span className="text-gray-800">{reads(word)}</span>
                </p>
              </div>
            ))}
          </div>
        </section>
      ))}

      <div className="sticky bottom-0 flex flex-wrap items-center gap-3 border-t border-gray-200 bg-white py-3">
        <Allow to="update" module="settings">
          <button
            onClick={save}
            disabled={saving || !changed}
            className="rounded-md bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700 disabled:opacity-50"
          >
            {saving ? 'Saving…' : 'Save'}
          </button>
        </Allow>
        {note && <span className="text-sm text-gray-600">{note}</span>}
      </div>
    </div>
  )
}
