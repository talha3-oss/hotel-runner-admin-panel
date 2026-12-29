'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { PlusIcon, PencilIcon, TrashIcon, CheckCircleIcon, XCircleIcon, ShieldCheckIcon } from '@heroicons/react/24/outline'
import {
  TeamMember,
  deleteTeamMember,
  fetchTeamMembers,
} from '../../../lib/api'
import { useAdminUser } from '../../../components/Allow'
import { useConfirm } from '../../../components/ConfirmProvider'
import { MODULES, allows } from '../../../lib/permissions'

/** "Bookings (read, update), Rooms (all)", as short as it can be said. */
function access(member: TeamMember): string[] {
  return MODULES.flatMap(({ key, label, actions }) => {
    const held = actions.filter((action) => allows(member, key, action))
    if (held.length === 0) return []
    return `${label} (${held.length === actions.length ? 'all' : held.join(', ')})`
  })
}

function Access({ list }: { list: string[] }) {
  if (list.length === 0) return <span className="text-xs text-gray-400">Dashboard only</span>
  return (
    <span className="block max-w-md text-xs text-gray-500" title={list.join('\n')}>
      {list.slice(0, 3).join(', ')}
      {list.length > 3 && <span className="text-gray-400"> and {list.length - 3} more</span>}
    </span>
  )
}

export default function TeamPage() {
  const askConfirm = useConfirm()
  const currentUserId = useAdminUser()?.id
  const [members, setMembers] = useState<TeamMember[]>([])
  const [loading, setLoading] = useState(true)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const load = useCallback(async () => {
    const token = localStorage.getItem('adminToken')
    if (!token) return
    setLoading(true)
    try {
      const result = await fetchTeamMembers(token)
      if (result.success) setMembers(result.members || [])
      else setError(result.message || 'Failed to load team members.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const handleDelete = async (id: string, email: string) => {
    const ok = await askConfirm({
      title: 'Delete this team member?',
      lines: [email, 'They lose their way into the panel at once.'],
      confirmLabel: 'Delete member',
    })
    if (!ok) return
    const token = localStorage.getItem('adminToken')
    if (!token) return
    setDeletingId(id)
    try {
      const result = await deleteTeamMember(token, id)
      if (result.success) {
        setMembers((prev) => prev.filter((m) => m.id !== id))
        setSuccess('Team member deleted.')
      } else {
        setError(result.message || 'Failed to delete team member.')
      }
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Team Members</h1>
          <p className="mt-1 text-sm text-gray-500">Create admin logins and choose what each person may see, add, change and delete.</p>
        </div>
        <Link
          href="/dashboard/team/new"
          className="inline-flex items-center gap-2 rounded-md bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700 transition-colors"
        >
          <PlusIcon className="h-4 w-4" />
          New Team Member
        </Link>
      </div>

      {error && <div className="rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      {success && <div className="rounded-md border border-green-300 bg-green-50 px-4 py-3 text-sm text-green-700">{success}</div>}

      {/* Team list */}
      {loading ? (
        <div className="rounded-xl bg-white shadow px-6 py-10 text-center text-sm text-gray-500">Loading team members…</div>
      ) : members.length === 0 ? (
        <div className="rounded-xl bg-white shadow px-6 py-16 text-center text-sm text-gray-400">
          No team members yet. Click <strong>New Team Member</strong> to create one.
        </div>
      ) : (
        <div className="rounded-xl bg-white shadow overflow-hidden">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Name</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider hidden md:table-cell">Role</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider hidden md:table-cell">Permissions</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider hidden sm:table-cell">Status</th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 bg-white">
              {members.map((member) => (
                <tr key={member.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-4 py-4">
                    <p className="text-sm font-medium text-gray-900 flex items-center gap-1.5">
                      {member.fullName || '—'}
                      {member.isSuperAdmin && <ShieldCheckIcon className="h-4 w-4 text-primary-600" title="Super admin" />}
                    </p>
                    <p className="text-xs text-gray-400 mt-0.5">{member.email}</p>
                  </td>
                  <td className="px-4 py-4 hidden md:table-cell">
                    {member.roleLabel ? (
                      <span className="inline-block rounded-full bg-blue-50 border border-blue-100 text-blue-600 text-xs px-2.5 py-0.5 font-medium">{member.roleLabel}</span>
                    ) : <span className="text-gray-300 text-xs">—</span>}
                  </td>
                  <td className="px-4 py-4 hidden md:table-cell">
                    {member.isSuperAdmin ? (
                      <span className="text-xs font-semibold text-primary-600">Everything</span>
                    ) : (
                      <Access list={access(member)} />
                    )}
                  </td>
                  <td className="px-4 py-4 hidden sm:table-cell">
                    {member.status === 'ACTIVE' ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-semibold text-green-700">
                        <CheckCircleIcon className="h-3.5 w-3.5" /> Active
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-semibold text-gray-500">
                        <XCircleIcon className="h-3.5 w-3.5" /> Inactive
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-4 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <Link
                        href={`/dashboard/team/${member.id}`}
                        className="inline-flex items-center gap-1 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 transition-colors"
                      >
                        <PencilIcon className="h-3.5 w-3.5" /> Edit
                      </Link>
                      {!member.isSuperAdmin && member.id !== currentUserId && (
                        <button
                          onClick={() => handleDelete(member.id, member.email)}
                          disabled={deletingId === member.id}
                          className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-100 transition-colors disabled:opacity-40"
                        >
                          <TrashIcon className="h-3.5 w-3.5" />
                          {deletingId === member.id ? '…' : 'Delete'}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
