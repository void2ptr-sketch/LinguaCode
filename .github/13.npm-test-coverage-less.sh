#!/bin/bash

cd $(git rev-parse --show-toplevel)

#npm run test:coverage
# ng test --coverage --coverage-reporters=text-summary 2>&1 | less -R
ng test --configuration coverage --no-watch --no-progress


