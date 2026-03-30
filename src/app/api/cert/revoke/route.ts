import { auth } from '@clerk/nextjs/server'
import clientPromise from '@/lib/mongodb'
import { NextResponse } from 'next/server'

export async function POST() {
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

    const latestCert = await db
      .collection('certificates')
      .find({ 'payload.userId': userId })
      .sort({ createdAt: -1 })
      .limit(1)
      .next()

    if (!latestCert) {
      return NextResponse.json(
        { success: false, message: '폐기할 인증서가 없습니다.' },
        { status: 404 },
      )
    }

    if (latestCert.revoked) {
      return NextResponse.json({
        success: true,
        message: '이미 폐기된 인증서입니다.',
      })
    }

    await db.collection('certificates').updateOne(
      { _id: latestCert._id },
      {
        $set: {
          revoked: true,
          revokedAt: new Date(),
        },
      },
    )

    return NextResponse.json({
      success: true,
      message: '인증서 폐기 완료',
    })
  } catch (error) {
    console.error('cert revoke error:', error)
    return NextResponse.json(
      { success: false, message: '인증서 폐기 중 오류 발생' },
      { status: 500 },
    )
  }
}
