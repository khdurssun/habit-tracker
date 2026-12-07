from pydantic import PostgresDsn, RedisDsn, computed_field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "Habit Tracker API"
    debug: bool = False

    postgres_host: str = "127.0.0.1"
    postgres_port: int = 5432
    postgres_user: str = "habit_user"
    postgres_password: str = "habit_pass"
    postgres_db: str = "habit_db"

    redis_host: str = "localhost"
    redis_port: int = 6379

    @computed_field
    @property
    def database_url(self) -> str:
        dsn = PostgresDsn.build(
            scheme="postgresql+psycopg",
            username=self.postgres_user,
            password=self.postgres_password,
            host=self.postgres_host,
            port=self.postgres_port,
            path=self.postgres_db,
        )
        return str(dsn)

    @computed_field
    @property
    def redis_url(self) -> str:
        dsn = RedisDsn.build(
            scheme="redis",
            host=self.redis_host,
            port=self.redis_port,
            path="0",
        )
        return str(dsn)


settings = Settings()
