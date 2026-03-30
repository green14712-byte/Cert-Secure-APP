import { auth } from '@clerk/nextjs/server'
import clientPromise from '@/lib/mongodb'
import { NextResponse } from 'next/server'

export async function GET() {
  try {
    const { userId } = await auth()

    if (!userId) {
      return NextResponse.json(
        { success: false, message: 'Unauthorized' },
        { status: 401 },
      )
    }

    const client = await clientPromise
    const db = client.db('certapp')

    const messages = await db
      .collection('messages')
      .find({ receiverId: userId })
      .sort({ createdAt: -1 })
      .toArray()

    return NextResponse.json({
      success: true,
      messages,
    })
  } catch (error) {
    console.error('inbox api error:', error)
    return NextResponse.json(
      { success: false, message: '받은 메시지 조회 중 오류 발생' },
      { status: 500 },
    )
  }
}
