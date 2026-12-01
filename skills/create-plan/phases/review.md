# Phase `review` (implementation)

In `review` the main
session runs the review tools chosen at the opening, by an agent that did not write the code,
writes what they found to `blueprint/reviews/<stage id>.json` (format in
`blueprint:docs-management`) and stops: the user fixes them from the panel, or the panel sends
them by itself 30 seconds later. After fixing, run the tools again and write the next round. The
review is done when a round finds nothing.
