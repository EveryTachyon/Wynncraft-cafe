FROM rust:1-slim-bookworm AS builder

WORKDIR /app
COPY Cargo.toml .
COPY src ./src
RUN cargo test --release && cargo build --release

FROM debian:bookworm-slim

RUN useradd --system --no-create-home --uid 10001 optimizer
COPY --from=builder /app/target/release/wynncraft-optimizer /usr/local/bin/wynncraft-optimizer
USER optimizer
ENV PORT=4174
EXPOSE 4174
ENTRYPOINT ["/usr/local/bin/wynncraft-optimizer"]
