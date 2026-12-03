# Phase `test` (implementation)

- **`test` and `review` (implementation) belong to the main session.** While building, every
session (the children too) runs its tests, and the panel already counts them per group. When the
stage reaches `test`, the children are merged and closed: the main session runs every group's
tests again on the merged work, and those counts are the ones that hold.
