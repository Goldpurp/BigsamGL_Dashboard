import { describe, expect, it, vi } from 'vitest'
import { ApiProblem } from '../lib/api-client'
import {
  operationReviewFromError,
  retryQueuedOperation,
} from '../context/LiveOperationsContext'

describe('operation concurrency review flow', () => {
  it('reads the duplicate review details returned by the API', () => {
    const review = operationReviewFromError(new ApiProblem({
      title:'Matching transaction detected',
      status:409,
      code:'DUPLICATE_OPERATION_CONFIRMATION_REQUIRED',
      operationReviewId:'02eb493d-d344-438b-8f9c-ad43ba75e9b2',
      conflictingReference:'BGL12345INV',
      conflictingUserName:'Kike Solarin',
      operationSummary:'Air shipment for Daniel to Lagos',
      retryAfterSeconds:2,
    }))

    expect(review).toEqual({
      reviewId:'02eb493d-d344-438b-8f9c-ad43ba75e9b2',
      conflictingOperationId:undefined,
      conflictingReference:'BGL12345INV',
      conflictingUserName:'Kike Solarin',
      summary:'Air shipment for Daniel to Lagos',
      queued:false,
      retryAfterSeconds:2,
    })
  })

  it('quietly retries a confirmed queued operation until it completes', async () => {
    vi.useFakeTimers()
    const retry = vi.fn()
      .mockResolvedValueOnce({
        operationReview:{
          reviewId:'review-id',
          queued:true,
          retryAfterSeconds:1,
        },
      })
      .mockResolvedValueOnce({ operationReview:undefined, id:'created-record' })

    const completion = retryQueuedOperation({
      operationReview:{
        reviewId:'review-id',
        queued:true,
        retryAfterSeconds:1,
      },
    }, retry)
    await vi.runAllTimersAsync()

    await expect(completion).resolves.toEqual({
      operationReview:undefined,
      id:'created-record',
    })
    expect(retry).toHaveBeenCalledTimes(2)
    expect(retry).toHaveBeenCalledWith('review-id')
    vi.useRealTimers()
  })
})
