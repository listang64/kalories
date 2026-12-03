import { useSharedRef } from '../lib/household'
import { preItemsFromDoc } from '../lib/preList'
import { useSharedDoc } from './useSharedDoc'

export function usePreList() {
  return useSharedDoc(useSharedRef('preliste'), preItemsFromDoc)
}
