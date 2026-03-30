import { auth, currentUser } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import clientPromise from '@/lib/mongodb'

export async function POST() {
  const { userId } = await auth()

  if (!userId) {
    return NextResponse.json(
      { success: false, message: 'Unauthorized' },
      { status: 401 },
    )
  }

  const clerkUser = await currentUser()

  if (!clerkUser) {
    return NextResponse.json(
      { success: false, message: 'Clerk user not found' },
      { status: 404 },
    )
  }

  const client = await clientPromise
  const db = client.db('certapp')

  const email = clerkUser.emailAddresses?.[0]?.emailAddress ?? ''
  const name =
    [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(' ') ||
    clerkUser.username ||
    'Unknown'

  await db.collection('users').updateOne(
    { clerkUserId: userId },
    {
      $set: {
        clerkUserId: userId,
        email,
        name,
        updatedAt: new Date(),
      },
      $setOnInsert: {
        createdAt: new Date(),
      },
    },
    { upsert: true },
  )

  return NextResponse.json({
    success: true,
    message: 'User synced successfully',
    user: {
      clerkUserId: userId,
      email,
      name,
    },
  })
}
