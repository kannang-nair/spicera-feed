# Spicera product feed
One-time setup (after creating an empty public GitHub repo, e.g. spicera-feed):
    cd feed-repo && git init -b main && git add -A && git commit -m "Initial feed"
    git remote add origin https://github.com/<you>/spicera-feed.git && git push -u origin main
Then GitHub > repo Settings > Pages > Deploy from branch: main / root.
Feed URL: https://<you>.github.io/spicera-feed/spicera-products.csv
Update later: ./scripts/publish-feed.sh
