'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import TeamMemberForm from '../../../../components/TeamMemberForm'
import { TeamMember, fetchTeamMembers } from '../../../../lib/api'

export default function EditTeamMemberPage() {
  const { id } = useParams<{ id: string }>()
  const [member, setMember] = useState<TeamMember | null>(null)
  const [problem, setProblem] = useState('')

  useEffect(() => {
    const token = localStorage.getItem('adminToken')
    if (!token) return
    fetchTeamMembers(token)
      .then((result) => {
        const found = (result.members || []).find((m: TeamMember) => m.id === id)
        if (found) setMember(found)
        else setProblem(result.success ? 'This team member no longer exists.' : result.message || 'This could not be loaded.')
      })
      .catch(() => setProblem('Could not reach the server.'))
  }, [id])

  if (member) return <TeamMemberForm member={member} />
  return (
    <div className="rounded-xl bg-white px-6 py-10 text-center text-sm text-gray-500 shadow">
      {problem || 'Loading…'}
      {problem && <Link href="/dashboard/team" className="mt-2 block font-semibold text-primary-700 hover:underline">Back to Team Members</Link>}
    </div>
  )
}
