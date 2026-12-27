FROM rust:1-bookworm AS build
WORKDIR /src
COPY Cargo.toml Cargo.lock ./
RUN mkdir src && echo 'fn main(){}' > src/main.rs && cargo build --release && rm -rf src target/release/deps/pzpanel*
COPY src ./src
COPY static ./static
RUN touch src/main.rs src/*.rs && cargo test --release && cargo build --release

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/* \
 && useradd -u 1000 -m panel
COPY --from=build /src/target/release/pzpanel /usr/local/bin/pzpanel
USER panel
EXPOSE 8090
CMD ["pzpanel"]
