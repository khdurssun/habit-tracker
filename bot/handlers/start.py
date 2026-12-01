from aiogram import Router
from aiogram.filters import CommandStart
from aiogram.types import Message

router = Router()

@router.message(CommandStart())
async def cmd_start(message: Message):
    if message.from_user is not None: 
        await message.answer(f"Привет, {message.from_user.full_name}!")
    else: 
        await message.answer("Привет, пользователь!")