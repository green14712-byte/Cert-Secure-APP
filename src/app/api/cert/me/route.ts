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

    const cert = await db
      .collection('certificates')
      .find({ 'payload.userId': userId })
      .sort({ createdAt: -1 })
      .limit(1)
      .next()

    if (!cert) {
      return NextResponse.json(
        {
          success: false,
          message: '인증서가 없습니다.',
        },
        { status: 404 },
      )
    }

    return NextResponse.json({
      success: true,
      certificate: cert,
    })
  } catch (error) {
    console.error('cert me api error:', error)

    return NextResponse.json(
      {
        success: false,
        message: '내 인증서 조회 중 오류 발생',
      },
      { status: 500 },
    )
  }
}
