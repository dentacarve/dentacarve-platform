# KrakenD CE gateway with the generated config baked in. Build context = repo root:
#   pnpm --filter @dd/gateway-routes krakend      # regenerate infra/krakend/krakend.json first
#   docker build -f infra/docker/krakend.Dockerfile -t dentacarve-krakend .
# Flexible config resolves {{ env `ORIGIN_URL` }} / {{ env `GATEWAY_SECRET` }} at start.
FROM krakend:2.7
ENV FC_ENABLE=1
COPY infra/krakend/krakend.json /etc/krakend/krakend.json
EXPOSE 8080
CMD ["run", "-c", "/etc/krakend/krakend.json"]
