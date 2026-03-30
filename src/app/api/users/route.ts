import { auth } from '@clerk/nextjs/server'
import clientPromise from '@/lib/mongodb'
import { NextResponse } from 'next/server'

export async function GET() {
  try {
    const { userId } = await auth()

    if (!userId) {
      return NextResponse.json(
        {
          success: false,
          message: 'Unauthorized',
        },
        { status: 401 },
      )
    }

    const client = await clientPromise
    const db = client.db('certapp')

    const users = await db
      .collection('users')
      .find({ clerkUserId: { $ne: userId } })
      .project({
        _id: 0,
        clerkUserId: 1,
        name: 1,
        email: 1,
      })
      .toArray()

    return NextResponse.json({
      success: true,
      users,
    })
  } catch (error) {
    console.error('users api error:', error)

    return NextResponse.json(
      {
        success: false,
        message: '사용자 목록 조회 중 오류 발생',
      },
      { status: 500 },
    )
  }
}
