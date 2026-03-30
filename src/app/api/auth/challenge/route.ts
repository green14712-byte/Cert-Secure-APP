import { auth } from '@clerk/nextjs/server'
import clientPromise from '@/lib/mongodb'
import { NextResponse } from 'next/server'
import crypto from 'crypto'

export async function POST() {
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

    const challenge = crypto.randomBytes(32).toString('hex')

    const client = await clientPromise
    const db = client.db('certapp')

    await db.collection('challenges').insertOne({
      userId,
      challenge,
      createdAt: new Date(),
    })

    return NextResponse.json({
      success: true,
      challenge,
    })
  } catch (error) {
    console.error('challenge error:', error)

    return NextResponse.json(
      {
        success: false,
        message: 'challenge 생성 중 오류 발생',
      },
      { status: 500 },
    )
  }
}
