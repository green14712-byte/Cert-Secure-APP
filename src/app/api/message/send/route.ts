import { auth } from '@clerk/nextjs/server'
import clientPromise from '@/lib/mongodb'
import { NextResponse } from 'next/server'

export async function POST(req: Request) {
  try {
    const { userId } = await auth()

    if (!userId) {
      return NextResponse.json(
        { success: false, message: 'Unauthorized' },
        { status: 401 },
      )
    }

    const body = await req.json()
    const { receiverId, encryptedMessage } = body

    if (!receiverId || !encryptedMessage) {
      return NextResponse.json(
        { success: false, message: '필수 값이 없습니다.' },
        { status: 400 },
      )
    }

    const client = await clientPromise
    const db = client.db('certapp')

    await db.collection('messages').insertOne({
      senderId: userId,
      receiverId,
      encryptedMessage,
      createdAt: new Date(),
    })

    return NextResponse.json({
      success: true,
      message: '메시지 전송 완료',
    })
  } catch (error) {
    console.error('send api error:', error)
    return NextResponse.json(
      { success: false, message: '메시지 전송 중 오류 발생' },
      { status: 500 },
    )
  }
}
